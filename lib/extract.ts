import { isFunctionWord } from "./function-words";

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

export const HEADWORD_SELECTOR =
  "dfn, [class*='term-name'], [class*='glossary-term'], [class*='headword'], [itemtype*='DefinedTerm'] [itemprop='name']";

export const MAX_HEADWORD_WORDS = 6;

export type PageContext = {
  path: string;
  title: string;
};

export function wordCount(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

export function isHeadword(element: Element): boolean {
  return element.matches(HEADWORD_SELECTOR) && wordCount(element.textContent ?? "") <= MAX_HEADWORD_WORDS;
}

export function isGlossaryPage(context: PageContext): boolean {
  return /glossary/i.test(context.path) || /glossary/i.test(context.title);
}

function isGlossaryEntryHeading(element: Element, context: PageContext): boolean {
  return element.tagName === "H1" && /\/glossary\/[^/]+\/?$/i.test(context.path);
}

export function isLinkOnlyItem(ownNodes: ChildNode[]): boolean {
  const meaningful = ownNodes.filter(
    (node) => node.nodeType !== Node.TEXT_NODE || (node.textContent ?? "").trim() !== "",
  );
  if (meaningful.length !== 1) return false;
  const only = meaningful[0];
  if (!(only instanceof Element)) return false;
  const link = only.tagName === "A" ? only : only.querySelector("a");
  return (
    link !== null &&
    link.textContent?.trim() === only.textContent?.trim() &&
    wordCount(only.textContent ?? "") <= MAX_HEADWORD_WORDS
  );
}

const URL_PATTERN = /https?:\/\/[^\s)\]>"']+/g;
const PATH_PATTERN = /(?<![\w./~-])[~.]?\/?[\w.-]+(?:\/[\w.-]+)+\/?(?![\w/])/g;
const FILE_PATTERN =
  /(?<![\w./-])[\w-]+(?:\.[\w-]+)*\.(?:ts|tsx|js|jsx|mjs|cjs|json|ya?ml|toml|md|py|go|rs|java|kt|rb|php|sh|txt|html|css|proto|lock|env|ini|conf|xml|csv|sql)(?![\w.])/g;

function isPath(text: string): boolean {
  return (text.match(/\//g) ?? []).length >= 2 || /\.[A-Za-z0-9]{1,5}$/.test(text);
}

const IDENTIFIER_PATTERN =
  /(?<![\w.])(?:v\d+(?:\.\d+)*|[a-z]+[A-Z][A-Za-z0-9]*|[A-Z][a-z0-9]+(?:[A-Z][a-z0-9]*)+|[A-Za-z]+_[A-Za-z0-9_]+|[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)+(?:\(\))?|[A-Za-z_$][\w$]*\(\))(?![\w])/g;

const WORD_PATTERN = /[A-Za-z][A-Za-z0-9'-]*[A-Za-z0-9]|[A-Za-z]/g;

function containsBlock(node: Node): boolean {
  return node instanceof Element && (node.matches(BLOCK_SELECTOR) || node.querySelector(BLOCK_SELECTOR) !== null);
}

export function ownChildNodes(element: Element): ChildNode[] {
  const nodes: ChildNode[] = [];
  for (const child of Array.from(element.childNodes)) {
    if (containsBlock(child)) break;
    nodes.push(child);
  }
  return nodes;
}

function collectSegments(node: Node, segments: Segment[]): void {
  if (node.nodeType === Node.TEXT_NODE) {
    const text = node.textContent ?? "";
    if (text.length > 0) segments.push({ kind: "text", text });
    return;
  }
  if (!(node instanceof Element)) return;
  if (CODE_TAGS.has(node.tagName) || isHeadword(node)) {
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

export function extractBlocks(root: ParentNode, context: PageContext = { path: "", title: "" }): Block[] {
  const blocks: Block[] = [];
  const glossary = isGlossaryPage(context);
  for (const element of Array.from(root.querySelectorAll<HTMLElement>(BLOCK_SELECTOR))) {
    if (element.closest(SKIP_SELECTOR)) continue;
    if (element.tagName === "DT" || isGlossaryEntryHeading(element, context)) continue;
    const ownNodes = ownChildNodes(element);
    const segments: Segment[] = [];
    for (const node of ownNodes) collectSegments(node, segments);
    const text = blockText(segments).trim();
    if (!/[A-Za-z]{2,}/.test(text)) continue;
    if (glossary && element.tagName === "LI" && isLinkOnlyItem(ownNodes)) continue;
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
  for (const match of withoutUrls.matchAll(PATH_PATTERN)) {
    const path = match[0].replace(/[.,;:]+$/, "");
    if (isPath(path)) terms.add(path);
  }
  for (const match of withoutUrls.matchAll(FILE_PATTERN)) terms.add(match[0]);
  for (const match of withoutUrls.matchAll(IDENTIFIER_PATTERN)) terms.add(match[0]);
  return [...terms];
}

export type ScannedTerms = {
  capitalized: string[];
  candidates: TermHit[];
};

export const ACRONYM_PATTERN = /^[A-Z]{2,}[a-z]?$/;

function isCapitalized(word: string): boolean {
  return word.length >= 2 && /^[A-Z]/.test(word);
}

export function scanTerms(text: string, extraTerms: ReadonlySet<string> = new Set(), heading = false): ScannedTerms {
  const ruleTerms = new Set(findRuleTerms(text));
  const capitalized = new Set<string>();
  const candidates = new Map<string, TermHit>();
  for (const sentence of splitSentences(text)) {
    const matches = [...sentence.replace(URL_PATTERN, (url) => " ".repeat(url.length)).matchAll(WORD_PATTERN)];
    const words = matches.map((match) => match[0]);
    const starts = new Set(
      matches.flatMap((match, index) => (/:\s*$/.test(sentence.slice(0, match.index ?? 0)) ? [index] : [])),
    );
    words.forEach((word, index) => {
      if (ruleTerms.has(word)) return;
      const next = words[index + 1];
      const atStart = index === 0 || starts.has(index);
      const keepsStart = heading && index === 0 && next !== undefined && isCapitalized(next);
      const ruled =
        ACRONYM_PATTERN.test(word) || (isCapitalized(word) && !isFunctionWord(word) && (!atStart || keepsStart));
      if (ruled) {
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

export function contentRoot(doc: Document): ParentNode {
  return doc.querySelector("main, article, [role='main']") ?? doc.body;
}
