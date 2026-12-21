import { browser } from "wxt/browser";
import { cachedJudge } from "@/lib/cached-judge";
import type { Block, TermHit } from "@/lib/extract";
import { fakeTranslator } from "@/lib/fake-translator";
import { type FetchHtml, GLOSSARY_MAX_AGE_MS, loadGlossary, type SiteGlossary } from "@/lib/glossary";
import type { Tev1Result } from "@/lib/judge";
import { type Applied, isIntactApplied, revert } from "@/lib/mask";
import type { JudgeMessage } from "@/lib/messages";
import { dictionaryItem, modelItem, siteGlossaryItem, tev1CacheItem } from "@/lib/settings";
import { isStatusNode, type StatusBox, statusBox } from "@/lib/status";
import { type PageResult, translatePage } from "@/lib/translate-page";
import { type Watcher, watchPage } from "@/lib/watch";

type PageState = {
  running: boolean;
  pending: boolean;
  active: boolean;
  applied: Applied[];
  seen: WeakSet<Node>;
  glossary: string[];
  watcher?: Watcher;
  translator?: TranslatorInstance;
};

const STATE_KEY = "__smartDocTranslator";
const LANGUAGES = { sourceLanguage: "en", targetLanguage: "ja" };
const QUIET_BLOCKS = 3;
const AUTO_HIDE_MS = 1500;

function pageState(): PageState {
  const holder = globalThis as unknown as Record<string, PageState | undefined>;
  holder[STATE_KEY] ??= {
    running: false,
    pending: false,
    active: false,
    applied: [],
    seen: new WeakSet(),
    glossary: [],
  };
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

const fetchHtml: FetchHtml = async (url) => {
  const response = await fetch(url, { credentials: "same-origin", signal: AbortSignal.timeout(8000) });
  if (!response.ok || !(response.headers.get("content-type") ?? "").includes("html")) return null;
  return { url: response.url, html: await response.text() };
};

async function siteGlossary(): Promise<{ glossary: SiteGlossary; fresh: boolean }> {
  const all = await siteGlossaryItem.getValue();
  const saved = all[location.host];
  if (saved && Date.now() - saved.fetchedAt < GLOSSARY_MAX_AGE_MS) return { glossary: saved, fresh: false };
  const glossary = await loadGlossary(document, fetchHtml);
  all[location.host] = glossary;
  await siteGlossaryItem.setValue(all);
  return { glossary, fresh: true };
}

async function createTranslator(status: StatusBox): Promise<TranslatorInstance | null> {
  if (import.meta.env.MODE === "e2e") return fakeTranslator();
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

function isDone(state: PageState): (block: Block) => boolean {
  return (block) => block.ownNodes.every((node) => state.seen.has(node));
}

function markDone(state: PageState): (nodes: readonly ChildNode[]) => void {
  return (nodes) => {
    for (const node of nodes) state.seen.add(node);
  };
}

async function translateNew(
  state: PageState,
  translator: TranslatorInstance,
  progress: (done: number, total: number) => void,
): Promise<PageResult> {
  const result = await translatePage(document, {
    dictionary: await dictionaryItem.getValue(),
    glossary: state.glossary,
    judge,
    translate: (text) => translator.translate(text),
    progress,
    isDone: isDone(state),
    markDone: markDone(state),
  });
  state.applied.push(...result.applied);
  return result;
}

function releaseRewritten(state: PageState): void {
  const kept: Applied[] = [];
  for (const applied of state.applied) {
    if (!applied.element.isConnected) continue;
    if (isIntactApplied(applied, (node) => state.seen.has(node))) {
      kept.push(applied);
      continue;
    }
    revert(applied);
    for (const node of [...applied.original, ...applied.inserted]) state.seen.delete(node);
  }
  state.applied = kept;
}

async function translateAdded(): Promise<void> {
  const state = pageState();
  const translator = state.translator;
  if (!state.active || !translator) return;
  if (state.running) {
    state.pending = true;
    return;
  }
  state.running = true;
  const status = statusBox(document);
  let shown = false;
  try {
    releaseRewritten(state);
    const result = await translateNew(state, translator, (done, total) => {
      if (total <= QUIET_BLOCKS) return;
      shown = true;
      status.show(`訳している（${done}/${total}）`);
    });
    if (result.failed > 0) {
      status.show(`${result.failed}ブロックは原文のまま残した．`);
      shown = true;
    }
    if (shown) status.hideLater(AUTO_HIDE_MS);
  } finally {
    state.running = false;
  }
  if (state.pending) {
    state.pending = false;
    await translateAdded();
  }
}

function stop(state: PageState): void {
  state.watcher?.stop();
  state.watcher = undefined;
  state.translator?.destroy();
  state.translator = undefined;
  for (const applied of state.applied.reverse()) revert(applied);
  state.applied = [];
  state.seen = new WeakSet();
  state.pending = false;
  state.active = false;
}

async function run(): Promise<void> {
  const state = pageState();
  const status = statusBox(document);
  if (state.running) return;
  if (state.active) {
    stop(state);
    status.show("原文に戻した．");
    status.hideLater();
    return;
  }
  state.running = true;
  try {
    status.show("用語を判定している…");
    const translator = await createTranslator(status);
    if (!translator) return;
    const site = await siteGlossary();
    state.glossary = site.glossary.terms;
    const result = await translateNew(state, translator, (done, total) =>
      status.show(`訳している（${done}/${total}）`),
    );
    state.translator = translator;
    state.active = true;
    state.watcher = watchPage(document, {
      seen: state.seen,
      ignore: isStatusNode,
      onChange: () => void translateAdded(),
    });
    const notes = [`${result.translated}ブロックを訳した．もう一度ボタンを押すと原文に戻る．`];
    if (site.fresh && site.glossary.terms.length > 0) {
      notes.push(`このサイトのグロッサリーから${site.glossary.terms.length}語を読み込んだ．`);
    }
    if (result.failed > 0) notes.push(`${result.failed}ブロックは原文のまま残した．`);
    if (!result.reachable) notes.push("Ollamaに届かないため，ルールと辞書だけで判定した．");
    status.show(notes.join(""));
    status.hideLater(result.reachable ? 4000 : 10000);
  } finally {
    state.running = false;
    if (state.active) void translateAdded();
  }
}

export default defineContentScript({
  registration: "runtime",
  main() {
    void run();
  },
});
