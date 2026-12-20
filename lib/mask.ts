import type { Block, Segment } from "./extract";
import { isIntact, type MaskToken, maskTerms, placeholder } from "./placeholder";

export type CodeToken = MaskToken & { element: Element };

export type MaskedBlock = {
  text: string;
  codes: CodeToken[];
  terms: MaskToken[];
};

export type Applied = {
  element: HTMLElement;
  original: ChildNode[];
  inserted: ChildNode[];
};

const PLACEHOLDER_PATTERN = /⟦(\d+)⟧/g;

export function mergeAdjacent(text: string, tokens: MaskToken[]): { text: string; terms: MaskToken[] } {
  const surfaces = new Map(tokens.map(({ token, surface }) => [token, surface]));
  let merged = text;
  let changed = true;
  while (changed) {
    changed = false;
    merged = merged.replace(/(⟦\d+⟧) (⟦\d+⟧)/g, (pair, first: string, second: string) => {
      const left = surfaces.get(first);
      const right = surfaces.get(second);
      if (left === undefined || right === undefined || changed) return pair;
      surfaces.set(first, `${left} ${right}`);
      surfaces.delete(second);
      changed = true;
      return first;
    });
  }
  const terms = tokens
    .filter(({ token }) => surfaces.has(token))
    .map(({ token }) => ({ token, surface: surfaces.get(token) ?? "" }));
  return { text: merged, terms };
}

export function maskBlock(segments: Segment[], keepTerms: string[]): MaskedBlock {
  const codes: CodeToken[] = [];
  let text = "";
  for (const segment of segments) {
    if (segment.kind === "code") {
      const token = placeholder(codes.length);
      codes.push({ token, surface: segment.text, element: segment.element });
      text += token;
    } else {
      text += segment.text;
    }
  }
  const normalized = text.replace(/\s+/g, " ").trim();
  const masked = maskTerms(normalized, keepTerms, codes.length);
  return { codes, ...mergeAdjacent(masked.text, masked.tokens) };
}

export function restoreNodes(translated: string, masked: MaskedBlock, doc: Document): ChildNode[] | null {
  if (!isIntact(translated, [...masked.codes, ...masked.terms])) return null;
  const byToken = new Map<string, () => ChildNode>();
  for (const code of masked.codes) byToken.set(code.token, () => code.element.cloneNode(true) as ChildNode);
  for (const term of masked.terms) byToken.set(term.token, () => doc.createTextNode(term.surface));
  const nodes: ChildNode[] = [];
  const spaced = translated
    .replace(/([A-Za-z0-9])(⟦\d+⟧)/g, "$1 $2")
    .replace(/(⟦\d+⟧)([A-Za-z0-9])/g, "$1 $2")
    .replace(/(⟦\d+⟧)(?=⟦\d+⟧)/g, "$1 ");
  let last = 0;
  for (const match of spaced.matchAll(PLACEHOLDER_PATTERN)) {
    const index = match.index ?? 0;
    if (index > last) nodes.push(doc.createTextNode(spaced.slice(last, index)));
    const make = byToken.get(match[0]);
    nodes.push(make ? make() : doc.createTextNode(match[0]));
    last = index + match[0].length;
  }
  if (last < spaced.length) nodes.push(doc.createTextNode(spaced.slice(last)));
  return nodes;
}

export function applyNodes(block: Block, nodes: ChildNode[]): Applied {
  const { element, ownNodes } = block;
  const anchor = ownNodes[0] ?? null;
  for (const node of nodes) element.insertBefore(node, anchor);
  for (const node of ownNodes) node.remove();
  return { element, original: ownNodes, inserted: nodes };
}

export function revert(applied: Applied): void {
  const anchor = applied.inserted[0] ?? null;
  if (anchor === null || anchor.parentNode !== applied.element) return;
  for (const node of applied.original) applied.element.insertBefore(node, anchor);
  for (const node of applied.inserted) node.remove();
}
