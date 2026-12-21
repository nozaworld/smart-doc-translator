export const FAKE_MARK = "【訳】";

export function fakeTranslate(text: string): string {
  return text.replace(/^(#+\s*)?/, `$1${FAKE_MARK}`);
}

export function fakeTranslator(): TranslatorInstance {
  return {
    translate: async (text) => fakeTranslate(text),
    destroy() {},
  };
}
