type AIAvailability = "unavailable" | "downloadable" | "downloading" | "available";

interface AIDownloadProgressEvent extends Event {
  loaded: number;
}

interface AICreateMonitor extends EventTarget {
  addEventListener(type: "downloadprogress", listener: (event: AIDownloadProgressEvent) => void): void;
}

interface TranslatorOptions {
  sourceLanguage: string;
  targetLanguage: string;
  monitor?: (monitor: AICreateMonitor) => void;
}

interface TranslatorInstance {
  translate(text: string): Promise<string>;
  measureInputUsage?(text: string): Promise<number>;
  inputQuota?: number;
  destroy(): void;
}

interface TranslatorStatic {
  availability(options: Omit<TranslatorOptions, "monitor">): Promise<AIAvailability>;
  create(options: TranslatorOptions): Promise<TranslatorInstance>;
}

interface LanguageModelExpected {
  type: "text";
  languages: string[];
}

interface LanguageModelPrompt {
  role: "system" | "user" | "assistant";
  content: string;
}

interface LanguageModelOptions {
  expectedInputs?: LanguageModelExpected[];
  expectedOutputs?: LanguageModelExpected[];
  initialPrompts?: LanguageModelPrompt[];
  monitor?: (monitor: AICreateMonitor) => void;
}

interface LanguageModelSession {
  prompt(input: string, options?: { responseConstraint?: unknown }): Promise<string>;
  destroy(): void;
}

interface LanguageModelStatic {
  availability(options?: Omit<LanguageModelOptions, "monitor" | "initialPrompts">): Promise<AIAvailability>;
  create(options?: LanguageModelOptions): Promise<LanguageModelSession>;
}

declare var Translator: TranslatorStatic | undefined;
declare var LanguageModel: LanguageModelStatic | undefined;
