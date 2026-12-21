import {
  type Block,
  codeWords,
  contentRoot,
  extractBlocks,
  findRuleTerms,
  scanTerms,
  splitSentences,
  type TermHit,
} from "./extract";
import { glossaryPattern, glossarySurfaces } from "./glossary";
import { type Dictionary, keepTerms, type Tev1Result, undecided } from "./judge";
import { type Applied, applyNodes, maskBlock, mergeAdjacent, restoreNodes } from "./mask";
import { isIntact, type MaskToken, maskTerms } from "./placeholder";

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
  isDone?: (block: Block) => boolean;
  markDone?: (nodes: readonly ChildNode[]) => void;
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

const JAPANESE = /[\u3040-\u30ff\u3400-\u9fff]/;

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function countWord(text: string, surface: string): number {
  return [...text.matchAll(new RegExp(`(?<![A-Za-z0-9])${escapeRegExp(surface)}(?![A-Za-z0-9])`, "g"))].length;
}

function expectsJapanese(sentence: string): boolean {
  return (sentence.replace(/⟦\d+⟧/g, " ").match(/\b[a-z]{2,}\b/g) ?? []).length >= 3;
}

type SentenceAttempt = {
  text: string;
  terms: MaskToken[];
  used: number;
  good: boolean;
  missing: string[];
  lost: number;
  broken: string[];
};

const MAX_SINGLE_DROPS = 6;

function bracketCount(text: string): number {
  return (text.match(/[⟦⟧]/g) ?? []).length;
}

async function translateSentence(
  sentence: string,
  keep: string[],
  start: number,
  heading: boolean,
  translate: (text: string) => Promise<string>,
): Promise<{ text: string; terms: MaskToken[]; used: number; good: boolean }> {
  const present = [...new Set(maskTerms(sentence, keep).tokens.map((token) => token.surface))];
  const codes = [...sentence.matchAll(/⟦\d+⟧/g)].map((match) => ({ token: match[0], surface: "" }));
  async function attempt(masks: string[]): Promise<SentenceAttempt> {
    const masked = maskTerms(sentence, masks, start);
    const merged = mergeAdjacent(masked.text, masked.tokens);
    const text = heading
      ? (await translate(`# ${merged.text}`)).replace(/^\s*#+\s*/, "")
      : await translate(withArticles(merged.text));
    const tokens = [...codes, ...merged.terms];
    const good =
      isIntact(text, tokens) &&
      bracketCount(text) === tokens.length * 2 &&
      !(expectsJapanese(sentence) && !JAPANESE.test(text));
    const missing = present.filter(
      (surface) => !masks.includes(surface) && countWord(text, surface) < countWord(sentence, surface),
    );
    const lost = missing.reduce((sum, surface) => sum + countWord(sentence, surface) - countWord(text, surface), 0);
    const broken = merged.terms.filter(({ token }) => text.split(token).length !== 2).map(({ surface }) => surface);
    return { text, terms: merged.terms, used: masked.tokens.length, good, missing, lost, broken };
  }
  const tried: SentenceAttempt[] = [await attempt([])];
  const plain = tried[0];
  if (plain?.good && plain.missing.length === 0) return plain;
  if (plain?.good && plain.missing.length < present.length) {
    const partial = await attempt(plain.missing);
    if (partial.good && partial.missing.length === 0) return partial;
    tried.push(partial);
  }
  if (present.length > 0) {
    const full = await attempt(present);
    if (full.good) return full;
    tried.push(full);
    const rest = present.filter((surface) => !full.broken.some((broken) => broken.includes(surface)));
    if (full.broken.length > 0 && rest.length > 0 && rest.length < present.length) {
      tried.push(await attempt(rest));
    } else if (full.broken.length === 0 && present.length > 1 && present.length <= MAX_SINGLE_DROPS) {
      for (const dropped of present) {
        const single = await attempt(present.filter((surface) => surface !== dropped));
        tried.push(single);
        if (single.good && single.lost <= countWord(sentence, dropped)) break;
      }
    }
  }
  const usable = tried.filter((item) => item.good).sort((a, b) => a.lost - b.lost);
  return usable[0] ?? { text: sentence, terms: [], used: 0, good: false };
}

function joinSentences(parts: string[]): string {
  return parts.reduce((joined, part) => {
    if (joined === "") return part;
    const space = /[A-Za-z0-9.,;:!?)⟧]$/.test(joined) && /^[A-Za-z0-9(⟦]/.test(part) ? " " : "";
    return `${joined}${space}${part}`;
  }, "");
}

export async function translateBlock(
  block: Block,
  keep: string[],
  translate: (text: string) => Promise<string>,
  doc: Document,
): Promise<ChildNode[] | null> {
  const base = maskBlock(block.segments, []);
  const heading = isHeading(block);
  const sentences = heading ? [base.text] : splitSentences(base.text);
  const terms: MaskToken[] = [];
  const parts: string[] = [];
  let start = base.codes.length;
  let translatedAny = false;
  for (const sentence of sentences) {
    const result = await translateSentence(sentence, keep, start, heading, translate);
    translatedAny ||= result.good;
    parts.push(result.text);
    terms.push(...result.terms);
    start += result.used;
  }
  if (!translatedAny) return null;
  return restoreNodes(joinSentences(parts), { text: base.text, codes: base.codes, terms }, doc);
}

export async function translatePage(doc: Document, deps: PageDeps): Promise<PageResult> {
  const blocks = extractBlocks(contentRoot(doc), { path: doc.location?.pathname ?? "", title: doc.title }).filter(
    (block) => !deps.isDone?.(block),
  );
  for (const block of blocks) deps.markDone?.(block.ownNodes);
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
      const blockKeep = [...keep, ...(rules.get(block) ?? [])];
      const rest = maskTerms(maskBlock(block.segments, []).text, blockKeep).text;
      if (/[A-Za-z]{2,}/.test(rest.replace(/⟦\d+⟧/g, ""))) {
        try {
          const nodes = await translateBlock(block, blockKeep, deps.translate, doc);
          if (nodes) {
            deps.markDone?.(nodes);
            applied.push(applyNodes(block, nodes));
          } else failed += 1;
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
