import { type Block, codeWords, contentRoot, extractBlocks, findRuleTerms, scanTerms, type TermHit } from "./extract";
import { glossaryPattern, glossarySurfaces } from "./glossary";
import { type Dictionary, keepTerms, type Tev1Result, undecided } from "./judge";
import { type Applied, applyNodes, maskBlock, restoreNodes } from "./mask";
import { maskTerms } from "./placeholder";

export type Progress = (done: number, total: number) => void;

export type PageResult = {
  applied: Applied[];
  translated: number;
  failed: number;
  reachable: boolean;
};

export type PageDeps = {
  dictionary: Dictionary;
  judge: (hits: TermHit[]) => Promise<Tev1Result>;
  translate: (text: string) => Promise<string>;
  progress: Progress;
  glossary?: string[];
  concurrency?: number;
};

type Collected = {
  capitalized: Set<string>;
  glossary: Set<string>;
  candidates: TermHit[];
  rules: Map<Block, string[]>;
};

function isHeading(block: Block): boolean {
  return /^H[1-6]$/.test(block.element.tagName);
}

function collect(blocks: Block[], extra: ReadonlySet<string>, pattern: RegExp | null): Collected {
  const capitalized = new Set<string>();
  const glossary = new Set<string>();
  const candidates = new Map<string, TermHit>();
  const rules = new Map<Block, string[]>();
  for (const block of blocks) {
    const text = maskBlock(block.segments, []).text;
    rules.set(block, findRuleTerms(text));
    const scanned = scanTerms(text, extra, isHeading(block));
    for (const word of scanned.capitalized) capitalized.add(word);
    for (const surface of glossarySurfaces(text, pattern)) glossary.add(surface);
    for (const hit of scanned.candidates) if (!candidates.has(hit.term)) candidates.set(hit.term, hit);
  }
  const decided = new Set([...capitalized, ...glossary]);
  return { capitalized, glossary, candidates: [...candidates.values()].filter((hit) => !decided.has(hit.term)), rules };
}

export function withArticles(text: string): string {
  return text.replace(/(^|[.!?]\s+)(⟦\d+⟧)(?=\s+[a-z])/g, "$1The $2");
}

type Attempt = { nodes: ChildNode[] | null; missing: string[] };

export async function translateBlock(
  block: Block,
  keep: string[],
  translate: (text: string) => Promise<string>,
  doc: Document,
): Promise<ChildNode[] | null> {
  const present = [
    ...new Set(maskTerms(maskBlock(block.segments, []).text, keep).tokens.map((token) => token.surface)),
  ];
  async function attempt(masks: string[]): Promise<Attempt> {
    const masked = maskBlock(block.segments, masks);
    const translated = isHeading(block)
      ? (await translate(`# ${masked.text}`)).replace(/^\s*#+\s*/, "")
      : await translate(withArticles(masked.text));
    const nodes = restoreNodes(translated, masked, doc);
    const missing = present.filter((surface) => !masks.includes(surface) && !translated.includes(surface));
    return { nodes, missing };
  }
  const plain = await attempt([]);
  if (plain.nodes && plain.missing.length === 0) return plain.nodes;
  const partial = plain.nodes ? await attempt(plain.missing) : null;
  if (partial?.nodes && partial.missing.length === 0) return partial.nodes;
  const full = await attempt(present);
  if (full.nodes) return full.nodes;
  return partial?.nodes ?? plain.nodes;
}

export async function translatePage(doc: Document, deps: PageDeps): Promise<PageResult> {
  const blocks = extractBlocks(contentRoot(doc), { path: doc.location?.pathname ?? "", title: doc.title });
  const extra = new Set([...codeWords(blocks), ...Object.keys(deps.dictionary)]);
  const { capitalized, glossary, candidates, rules } = collect(blocks, extra, glossaryPattern(deps.glossary ?? []));
  const toAsk = undecided(candidates, deps.dictionary);
  const tev1 = toAsk.length > 0 ? await deps.judge(toAsk) : { reachable: true, probabilities: {} };
  const ruled = [...new Set([...capitalized, ...glossary])];
  const capitalHits = ruled.map((term) => ({ term, sentence: "" }));
  const probabilities: Record<string, number | null> = { ...tev1.probabilities };
  for (const term of ruled) probabilities[term] = 1;
  const keep = keepTerms([...capitalHits, ...candidates], deps.dictionary, probabilities);

  const applied: Applied[] = [];
  let failed = 0;
  let done = 0;
  let next = 0;
  async function worker(): Promise<void> {
    while (next < blocks.length) {
      const block = blocks[next];
      next += 1;
      if (!block) return;
      const base = maskBlock(block.segments, []).text;
      if (/[A-Za-z]{2,}/.test(base.replace(/⟦\d+⟧/g, ""))) {
        try {
          const nodes = await translateBlock(block, [...keep, ...(rules.get(block) ?? [])], deps.translate, doc);
          if (nodes) applied.push(applyNodes(block, nodes));
          else failed += 1;
        } catch {
          failed += 1;
        }
      }
      done += 1;
      deps.progress(done, blocks.length);
    }
  }
  await Promise.all(Array.from({ length: Math.min(deps.concurrency ?? 4, blocks.length) }, worker));
  return { applied, translated: applied.length, failed, reachable: tev1.reachable };
}
