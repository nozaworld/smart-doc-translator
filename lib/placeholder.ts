export type MaskToken = {
  token: string;
  surface: string;
};

export type Masked = {
  text: string;
  tokens: MaskToken[];
};

export function placeholder(index: number): string {
  return `⟦${index}⟧`;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function termPattern(term: string): RegExp {
  return new RegExp(`(?<![A-Za-z0-9])${escapeRegExp(term)}(?:es|s)?(?![A-Za-z0-9])`, "g");
}

export function maskTerms(text: string, terms: string[], start = 0): Masked {
  const ordered = [...new Set(terms)].sort((a, b) => b.length - a.length);
  const tokens: MaskToken[] = [];
  let masked = text;
  for (const term of ordered) {
    masked = masked.replace(termPattern(term), (surface) => {
      const token = placeholder(start + tokens.length);
      tokens.push({ token, surface });
      return token;
    });
  }
  return { text: masked, tokens };
}

export function isIntact(translated: string, tokens: MaskToken[]): boolean {
  return tokens.every(({ token }) => translated.split(token).length === 2);
}
