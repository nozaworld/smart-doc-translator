import { type Block, codeWords, extractBlocks, findCandidates, findRuleTerms, type TermHit } from "./extract";
import { type Dictionary, keepTerms, type Tev1Result, undecided } from "./judge";
import { type Applied, applyNodes, maskBlock, restoreNodes } from "./mask";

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
};

export function contentRoot(doc: Document): ParentNode {
  return doc.querySelector("main, article, [role='main']") ?? doc.body;
}

function collectHits(blocks: Block[], extra: ReadonlySet<string>): { hits: TermHit[]; rules: Map<Block, string[]> } {
  const hits = new Map<string, TermHit>();
  const rules = new Map<Block, string[]>();
  for (const block of blocks) {
    const text = maskBlock(block.segments, []).text;
    rules.set(block, findRuleTerms(text));
    for (const hit of findCandidates(text, extra)) if (!hits.has(hit.term)) hits.set(hit.term, hit);
  }
  return { hits: [...hits.values()], rules };
}

export async function translatePage(doc: Document, deps: PageDeps): Promise<PageResult> {
  const blocks = extractBlocks(contentRoot(doc));
  const extra = new Set([...codeWords(blocks), ...Object.keys(deps.dictionary)]);
  const { hits, rules } = collectHits(blocks, extra);
  const toAsk = undecided(hits, deps.dictionary);
  const tev1 = toAsk.length > 0 ? await deps.judge(toAsk) : { reachable: true, probabilities: {} };
  const keep = keepTerms(hits, deps.dictionary, tev1.probabilities);
  const applied: Applied[] = [];
  let failed = 0;
  let done = 0;
  for (const block of blocks) {
    const masked = maskBlock(block.segments, [...keep, ...(rules.get(block) ?? [])]);
    if (/[A-Za-z]{2,}/.test(masked.text.replace(/⟦\d+⟧/g, ""))) {
      try {
        const nodes = restoreNodes(await deps.translate(masked.text), masked, doc);
        if (nodes) applied.push(applyNodes(block, nodes));
        else failed += 1;
      } catch {
        failed += 1;
      }
    }
    done += 1;
    deps.progress(done, blocks.length);
  }
  return { applied, translated: applied.length, failed, reachable: tev1.reachable };
}
