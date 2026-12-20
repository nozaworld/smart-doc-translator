type TranslatorAvailability = "unavailable" | "downloadable" | "downloading" | "available";

interface TranslatorLanguages {
  sourceLanguage: string;
  targetLanguage: string;
}

interface TranslatorMonitor extends EventTarget {
  addEventListener(type: "downloadprogress", listener: (event: Event & { loaded: number }) => void): void;
}

interface TranslatorCreateOptions extends TranslatorLanguages {
  monitor?: (monitor: TranslatorMonitor) => void;
}

interface TranslatorInstance {
  translate(input: string): Promise<string>;
  destroy(): void;
}

declare var Translator:
  | {
      availability(options: TranslatorLanguages): Promise<TranslatorAvailability>;
      create(options: TranslatorCreateOptions): Promise<TranslatorInstance>;
    }
  | undefined;
