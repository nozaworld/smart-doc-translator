export type Segment = { kind: "text"; text: string } | { kind: "code"; element: Element; text: string };

export type Block = {
  element: HTMLElement;
  ownNodes: ChildNode[];
  segments: Segment[];
};

export type TermHit = {
  term: string;
  sentence: string;
};

export const BLOCK_SELECTOR = "p, li, h1, h2, h3, h4, h5, h6, dt, dd, th, td, figcaption, caption, summary, blockquote";

const SKIP_SELECTOR = "pre, code, kbd, samp, script, style, noscript, textarea, nav, svg, math, [contenteditable]";

const CODE_TAGS = new Set(["CODE", "KBD", "SAMP", "VAR"]);

const URL_PATTERN = /https?:\/\/[^\s)\]>"']+/g;

const IDENTIFIER_PATTERN =
  /(?<![\w.])(?:v\d+(?:\.\d+)*|[a-z]+[A-Z][A-Za-z0-9]*|[A-Z][a-z0-9]+(?:[A-Z][a-z0-9]*)+|[A-Za-z]+_[A-Za-z0-9_]+|[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)+(?:\(\))?|[A-Za-z_$][\w$]*\(\))(?![\w])/g;

const WORD_PATTERN = /[A-Za-z][A-Za-z0-9'-]*[A-Za-z0-9]|[A-Za-z]/g;

function containsBlock(node: Node): boolean {
  return node instanceof Element && (node.matches(BLOCK_SELECTOR) || node.querySelector(BLOCK_SELECTOR) !== null);
}

function collectSegments(node: Node, segments: Segment[]): void {
  if (node.nodeType === Node.TEXT_NODE) {
    const text = node.textContent ?? "";
    if (text.length > 0) segments.push({ kind: "text", text });
    return;
  }
  if (!(node instanceof Element)) return;
  if (CODE_TAGS.has(node.tagName)) {
    segments.push({ kind: "code", element: node, text: node.textContent ?? "" });
    return;
  }
  if (node.tagName === "BR") {
    segments.push({ kind: "text", text: " " });
    return;
  }
  if (node.matches("script, style, noscript, svg, math")) return;
  for (const child of Array.from(node.childNodes)) collectSegments(child, segments);
}

export function blockText(segments: Segment[]): string {
  return segments.map((segment) => segment.text).join("");
}

export function extractBlocks(root: ParentNode): Block[] {
  const blocks: Block[] = [];
  for (const element of Array.from(root.querySelectorAll<HTMLElement>(BLOCK_SELECTOR))) {
    if (element.closest(SKIP_SELECTOR)) continue;
    const ownNodes: ChildNode[] = [];
    for (const child of Array.from(element.childNodes)) {
      if (containsBlock(child)) break;
      ownNodes.push(child);
    }
    const segments: Segment[] = [];
    for (const node of ownNodes) collectSegments(node, segments);
    const text = blockText(segments).trim();
    if (!/[A-Za-z]{2,}/.test(text)) continue;
    blocks.push({ element, ownNodes, segments });
  }
  return blocks;
}

export function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+(?=[A-Z0-9"'`(])/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length > 0);
}

export function findRuleTerms(text: string): string[] {
  const terms = new Set<string>();
  for (const match of text.matchAll(URL_PATTERN)) terms.add(match[0].replace(/[.,;:]+$/, ""));
  const withoutUrls = text.replace(URL_PATTERN, " ");
  for (const match of withoutUrls.matchAll(IDENTIFIER_PATTERN)) terms.add(match[0]);
  return [...terms];
}

export type ScannedTerms = {
  capitalized: string[];
  candidates: TermHit[];
};

export const ACRONYM_PATTERN = /^[A-Z]{2,}[a-z]?$/;

const ARTICLES = new Set(["The", "A", "An"]);

function isCapitalized(word: string): boolean {
  return word.length >= 2 && /^[A-Z]/.test(word);
}

export function scanTerms(text: string, extraTerms: ReadonlySet<string> = new Set(), heading = false): ScannedTerms {
  const ruleTerms = new Set(findRuleTerms(text));
  const capitalized = new Set<string>();
  const candidates = new Map<string, TermHit>();
  for (const sentence of splitSentences(text)) {
    const words = [...sentence.replace(URL_PATTERN, " ").matchAll(WORD_PATTERN)].map((match) => match[0]);
    words.forEach((word, index) => {
      if (ruleTerms.has(word)) return;
      const next = words[index + 1];
      const keepsStart = heading && index === 0 && !ARTICLES.has(word) && next !== undefined && isCapitalized(next);
      if (ACRONYM_PATTERN.test(word) || (isCapitalized(word) && (index > 0 || keepsStart))) {
        capitalized.add(word);
      } else if (extraTerms.has(word) && !candidates.has(word)) {
        candidates.set(word, { term: word, sentence });
      }
    });
  }
  return { capitalized: [...capitalized], candidates: [...candidates.values()] };
}

export function codeWords(blocks: Block[]): Set<string> {
  const words = new Set<string>();
  for (const block of blocks) {
    for (const segment of block.segments) {
      if (segment.kind !== "code") continue;
      const text = segment.text.trim();
      if (/^[A-Za-z][A-Za-z0-9]*$/.test(text)) words.add(text);
    }
  }
  return words;
}
