import { browser } from "wxt/browser";
import { cachedJudge } from "@/lib/cached-judge";
import type { TermHit } from "@/lib/extract";
import type { Tev1Result } from "@/lib/judge";
import { type Applied, revert } from "@/lib/mask";
import type { JudgeMessage } from "@/lib/messages";
import { dictionaryItem, modelItem, tev1CacheItem } from "@/lib/settings";
import { type StatusBox, statusBox } from "@/lib/status";
import { translatePage } from "@/lib/translate-page";

type PageState = { running: boolean; applied: Applied[] };

const STATE_KEY = "__smartDocTranslator";
const LANGUAGES = { sourceLanguage: "en", targetLanguage: "ja" };

function pageState(): PageState {
  const holder = globalThis as unknown as Record<string, PageState | undefined>;
  holder[STATE_KEY] ??= { running: false, applied: [] };
  return holder[STATE_KEY];
}

async function askBackground(hits: TermHit[]): Promise<Tev1Result> {
  try {
    const message: JudgeMessage = { type: "judge", hits };
    return (await browser.runtime.sendMessage(message)) as Tev1Result;
  } catch {
    return { reachable: false, probabilities: {} };
  }
}

async function judge(hits: TermHit[]): Promise<Tev1Result> {
  const model = await modelItem.getValue();
  return cachedJudge(
    hits,
    {
      load: async () => (await tev1CacheItem.getValue())[model] ?? {},
      save: async (cache) => {
        const all = await tev1CacheItem.getValue();
        all[model] = cache;
        await tev1CacheItem.setValue(all);
      },
    },
    askBackground,
  );
}

async function createTranslator(status: StatusBox): Promise<TranslatorInstance | null> {
  if (typeof Translator === "undefined") {
    status.show("このChromeではTranslator APIを使えない（Chrome 138以降のデスクトップ版が要る）．");
    return null;
  }
  const api = Translator;
  const availability = await api.availability(LANGUAGES);
  if (availability === "unavailable") {
    status.show("英語から日本語への翻訳モデルを，このChromeでは使えない．");
    return null;
  }
  const create = () =>
    api.create({
      ...LANGUAGES,
      monitor(monitor) {
        monitor.addEventListener("downloadprogress", (event) => {
          status.show(`翻訳モデルをダウンロードしている（${Math.round(event.loaded * 100)}%）`);
        });
      },
    });
  if (availability === "available") return create();
  return new Promise((resolve) => {
    status.show("英語から日本語への翻訳モデルのダウンロードが要る．");
    status.button("ダウンロードして訳す", () => {
      create().then(resolve, () => {
        status.show("翻訳モデルのダウンロードに失敗した．");
        resolve(null);
      });
    });
  });
}

async function run(): Promise<void> {
  const state = pageState();
  const status = statusBox(document);
  if (state.running) return;
  if (state.applied.length > 0) {
    for (const applied of state.applied.reverse()) revert(applied);
    state.applied = [];
    status.show("原文に戻した．");
    status.hideLater();
    return;
  }
  state.running = true;
  try {
    status.show("用語を判定している…");
    const translator = await createTranslator(status);
    if (!translator) return;
    const result = await translatePage(document, {
      dictionary: await dictionaryItem.getValue(),
      judge,
      translate: (text) => translator.translate(text),
      progress: (done, total) => status.show(`訳している（${done}/${total}）`),
    });
    translator.destroy();
    state.applied = result.applied;
    const notes = [`${result.translated}ブロックを訳した．もう一度ボタンを押すと原文に戻る．`];
    if (result.failed > 0) notes.push(`${result.failed}ブロックは原文のまま残した．`);
    if (!result.reachable) notes.push("Ollamaに届かないため，ルールと辞書だけで判定した．");
    status.show(notes.join(""));
    status.hideLater(result.reachable ? 4000 : 10000);
  } finally {
    state.running = false;
  }
}

export default defineContentScript({
  registration: "runtime",
  main() {
    void run();
  },
});
