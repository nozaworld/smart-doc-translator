export type PlaceholderFormat = {
  id: string;
  make: (index: number) => string;
};

export type MaskToken = {
  token: string;
  surface: string;
};

export type Masked = {
  text: string;
  tokens: MaskToken[];
};

export const PLACEHOLDER_FORMATS: PlaceholderFormat[] = [
  { id: "white-square-bracket", make: (i) => `⟦${i}⟧` },
  { id: "double-square-bracket", make: (i) => `[[${i}]]` },
  { id: "xml-self-closing", make: (i) => `<x${i}/>` },
  { id: "curly-brace", make: (i) => `{${i}}` },
  { id: "underscore-token", make: (i) => `__T${i}__` },
  { id: "private-use-area", make: (i) => `\uE000${i}\uE001` },
  { id: "letter-code", make: (i) => `ZQX${i}` },
];

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function termPattern(term: string): RegExp {
  return new RegExp(`(?<![A-Za-z0-9])${escapeRegExp(term)}(?:es|s)?(?![A-Za-z0-9])`, "g");
}

export function mask(text: string, terms: string[], format: PlaceholderFormat): Masked {
  const ordered = [...new Set(terms)].sort((a, b) => b.length - a.length);
  const tokens: MaskToken[] = [];
  let masked = text;
  for (const term of ordered) {
    masked = masked.replace(termPattern(term), (surface) => {
      const token = format.make(tokens.length);
      tokens.push({ token, surface });
      return token;
    });
  }
  return { text: masked, tokens };
}

export function unmask(text: string, tokens: MaskToken[]): string {
  let restored = text;
  for (const { token, surface } of tokens) {
    restored = restored.split(token).join(surface);
  }
  return restored;
}

export function countIntact(translated: string, tokens: MaskToken[]): number {
  return tokens.filter(({ token }) => translated.split(token).length === 2).length;
}
