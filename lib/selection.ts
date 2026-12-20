const MAX_WORDS = 6;
const MAX_LENGTH = 80;

export function termFromSelection(text: string): string | null {
  const term = text
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[\s"'“”‘’([{<]+|[\s"'“”‘’)\]}>.,;:!?]+$/g, "");
  if (term.length < 2 || term.length > MAX_LENGTH) return null;
  if (!/[A-Za-z]/.test(term) || /[\u3040-\u30ff\u3400-\u9fff]/.test(term)) return null;
  if (term.split(" ").length > MAX_WORDS) return null;
  return term;
}
