import {
  contentRoot,
  HEADWORD_SELECTOR,
  isGlossaryPage,
  isHeadword,
  isLinkOnlyItem,
  MAX_HEADWORD_WORDS,
  type PageContext,
  wordCount,
} from "./extract";

export type SiteGlossary = {
  url: string | null;
  terms: string[];
  fetchedAt: number;
};

export type FetchHtml = (url: string) => Promise<{ url: string; html: string } | null>;

export const GLOSSARY_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

const FALLBACK_PATHS = ["/glossary", "/docs/glossary"];

const OUTSIDE_CONTENT = "nav, header, footer, aside";

function cleanHeadword(text: string): string | null {
  const cleaned = text
    .replace(/\([^)]*\)/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (cleaned.length < 2 || !/[A-Za-z]/.test(cleaned) || wordCount(cleaned) > MAX_HEADWORD_WORDS) return null;
  return cleaned;
}

export function extractHeadwords(root: ParentNode, context: PageContext): string[] {
  const words = new Set<string>();
  const add = (text: string | null) => {
    const cleaned = cleanHeadword(text ?? "");
    if (cleaned) words.add(cleaned);
  };
  for (const element of Array.from(root.querySelectorAll(`${HEADWORD_SELECTOR}, dt`))) {
    if (element.closest(OUTSIDE_CONTENT)) continue;
    if (element.tagName === "DT" || isHeadword(element)) add(element.textContent);
  }
  if (isGlossaryPage(context)) {
    for (const item of Array.from(root.querySelectorAll("li"))) {
      if (item.closest(OUTSIDE_CONTENT)) continue;
      if (isLinkOnlyItem(Array.from(item.childNodes))) add(item.textContent);
    }
  }
  return [...words];
}

export function glossaryUrls(doc: Document): string[] {
  const origin = doc.location.origin;
  const urls: string[] = [];
  for (const link of Array.from(doc.querySelectorAll<HTMLAnchorElement>("a[href]"))) {
    let url: URL;
    try {
      url = new URL(link.getAttribute("href") ?? "", doc.baseURI);
    } catch {
      continue;
    }
    if (url.origin !== origin) continue;
    const match = url.pathname.match(/^(.*?\/glossary)(?:\/|$)/i);
    if (match?.[1]) urls.push(`${origin}${match[1]}`);
  }
  for (const path of FALLBACK_PATHS) urls.push(`${origin}${path}`);
  return [...new Set(urls)];
}

export async function loadGlossary(doc: Document, fetchHtml: FetchHtml, now = Date.now()): Promise<SiteGlossary> {
  for (const candidate of glossaryUrls(doc)) {
    const fetched = await fetchHtml(candidate).catch(() => null);
    if (!fetched) continue;
    const page = new DOMParser().parseFromString(fetched.html, "text/html");
    const context = { path: new URL(fetched.url).pathname, title: page.title };
    if (!isGlossaryPage(context)) continue;
    const terms = extractHeadwords(contentRoot(page), context);
    if (terms.length > 0) return { url: fetched.url, terms, fetchedAt: now };
  }
  return { url: null, terms: [], fetchedAt: now };
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function glossaryPattern(terms: string[]): RegExp | null {
  if (terms.length === 0) return null;
  const alternatives = [...new Set(terms)]
    .sort((a, b) => b.length - a.length)
    .map((term) => escapeRegExp(term).replace(/\s+/g, "\\s+"));
  return new RegExp(`(?<![A-Za-z0-9])(?:${alternatives.join("|")})(?:es|s)?(?![A-Za-z0-9])`, "gi");
}

export function glossarySurfaces(text: string, pattern: RegExp | null): string[] {
  if (!pattern) return [];
  return [...new Set([...text.matchAll(pattern)].map((match) => match[0]))];
}
