import evalTerms from "../../spike/eval-terms.json";
import {
  buildBatches,
  decideVerdict,
  type EvalItem,
  type Judgement,
  readNoul,
  summarize,
} from "../../spike/evaluation";
import { countIntact, mask, PLACEHOLDER_FORMATS, unmask } from "../../spike/placeholder";

type Log = (message: string) => void;

const items = evalTerms as EvalItem[];
const results: Record<string, unknown> = {
  startedAt: new Date().toISOString(),
  userAgent: navigator.userAgent,
};

const SAMPLE_SENTENCE =
  "A Pod is the smallest deployable unit of computing that you can create and manage in Kubernetes.";
const SAMPLE_KEEP_TERMS = ["Pod", "Kubernetes"];

function element<T extends HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) {
    throw new Error(`#${id} not found`);
  }
  return found as T;
}

function logger(id: string): Log {
  const target = element<HTMLPreElement>(id);
  return (message) => {
    target.textContent += `${message}\n`;
  };
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? `${error.name}: ${error.message}` : String(error);
}

function progressMonitor(log: Log) {
  return (monitor: AICreateMonitor) => {
    monitor.addEventListener("downloadprogress", (event) => {
      log(`ダウンロード ${Math.round(event.loaded * 100)}%`);
    });
  };
}

async function timed<T>(run: () => Promise<T>): Promise<{ value: T; ms: number }> {
  const start = performance.now();
  const value = await run();
  return { value, ms: Math.round(performance.now() - start) };
}

function renderTable(containerId: string, headers: string[], rows: (string | number)[][]): void {
  const container = element<HTMLDivElement>(containerId);
  container.replaceChildren();
  const table = document.createElement("table");
  const headRow = document.createElement("tr");
  for (const header of headers) {
    const th = document.createElement("th");
    th.textContent = header;
    headRow.append(th);
  }
  table.append(headRow);
  for (const row of rows) {
    const tr = document.createElement("tr");
    for (const cell of row) {
      const td = document.createElement("td");
      td.textContent = String(cell);
      tr.append(td);
    }
    table.append(tr);
  }
  container.append(table);
}

let translator: TranslatorInstance | null = null;

async function getTranslator(log: Log): Promise<TranslatorInstance> {
  if (translator) {
    return translator;
  }
  if (typeof Translator === "undefined") {
    throw new Error("Translator is not defined in this page");
  }
  translator = await Translator.create({ sourceLanguage: "en", targetLanguage: "ja", monitor: progressMonitor(log) });
  return translator;
}

element("check-translator").addEventListener("click", async () => {
  const log = logger("env-log");
  const record: Record<string, unknown> = {};
  results.translator = record;
  try {
    if (typeof Translator === "undefined") {
      record.supported = false;
      log("Translator: このページにTranslatorがない");
      return;
    }
    record.supported = true;
    record.availability = await Translator.availability({ sourceLanguage: "en", targetLanguage: "ja" });
    log(`Translator.availability(en→ja): ${record.availability}`);
    const created = await timed(() => getTranslator(log));
    record.createMs = created.ms;
    const translated = await timed(() => created.value.translate(SAMPLE_SENTENCE));
    record.sample = { input: SAMPLE_SENTENCE, output: translated.value, ms: translated.ms };
    log(`Translatorの訳文（${translated.ms}ms）: ${translated.value}`);
  } catch (error) {
    record.error = errorMessage(error);
    log(`Translatorのエラー: ${record.error}`);
  }
});

element("check-language-model").addEventListener("click", async () => {
  const log = logger("env-log");
  const record: Record<string, unknown> = {};
  results.languageModel = record;
  try {
    if (typeof LanguageModel === "undefined") {
      record.supported = false;
      log("Prompt API: このページにLanguageModelがない");
      return;
    }
    record.supported = true;
    const languageModel = LanguageModel;
    const expected = {
      expectedInputs: [{ type: "text" as const, languages: ["en"] }],
      expectedOutputs: [{ type: "text" as const, languages: ["ja"] }],
    };
    record.availability = await languageModel.availability(expected);
    log(`LanguageModel.availability(en→ja): ${record.availability}`);
    if (record.availability === "unavailable") {
      return;
    }
    const created = await timed(() =>
      languageModel.create({
        ...expected,
        initialPrompts: [
          {
            role: "system",
            content: `You translate English software documentation into natural Japanese. Keep these terms exactly in English: ${SAMPLE_KEEP_TERMS.join(", ")}. Output only the translation.`,
          },
        ],
        monitor: progressMonitor(log),
      }),
    );
    record.createMs = created.ms;
    const answered = await timed(() => created.value.prompt(SAMPLE_SENTENCE));
    record.sample = { input: SAMPLE_SENTENCE, output: answered.value, ms: answered.ms };
    log(`Gemini Nanoの訳文（${answered.ms}ms）: ${answered.value}`);
    created.value.destroy();
  } catch (error) {
    record.error = errorMessage(error);
    log(`Prompt APIのエラー: ${record.error}`);
  }
});

function tev1Endpoint(): string {
  return `${element<HTMLInputElement>("ollama-url").value.replace(/\/$/, "")}/v1/systemone`;
}

function tev1Model(): string {
  return element<HTMLSelectElement>("tev1-model").value;
}

function threshold(): number {
  return Number(element<HTMLInputElement>("threshold").value);
}

type Tev1Response = { status: number; text: string; json: unknown; ms: number };

async function postTev1(body: unknown): Promise<Tev1Response> {
  const { value, ms } = await timed(async () => {
    const response = await fetch(tev1Endpoint(), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return { status: response.status, text: await response.text() };
  });
  let json: unknown = null;
  try {
    json = JSON.parse(value.text);
  } catch {
    json = null;
  }
  return { ...value, json, ms };
}

function tev1Hint(log: Log, error: unknown): void {
  log(`tev1のエラー: ${errorMessage(error)}`);
  log("Ollamaが起動しているか，OLLAMA_ORIGINSに chrome-extension://* が入っているかを確かめる（spike/README.md）");
}

element("tev1-one").addEventListener("click", async () => {
  const log = logger("tev1-log");
  const [batch] = buildBatches(items, tev1Model());
  if (!batch) {
    log("評価データが空");
    return;
  }
  log(`送る内容: ${JSON.stringify(batch.request, null, 2)}`);
  try {
    const response = await postTev1(batch.request);
    results.tev1Sample = { request: batch.request, response };
    log(`HTTP ${response.status}（${response.ms}ms）`);
    log(`応答: ${response.text}`);
    if (response.status === 403) {
      log("403はOllamaがoriginを拒んだときに返る．OLLAMA_ORIGINSを確かめる");
    }
  } catch (error) {
    tev1Hint(log, error);
  }
});

element("tev1-all").addEventListener("click", async () => {
  const log = logger("tev1-log");
  const model = tev1Model();
  const batches = buildBatches(items, model);
  const expectedById = new Map(items.map((item) => [item.id, item]));
  const judgements: Judgement[] = [];
  const latencies: number[] = [];
  const errors: string[] = [];
  log(`${items.length}件を${batches.length}回のリクエストで送る（モデル: ${model}）`);
  for (const [index, batch] of batches.entries()) {
    let response: Tev1Response | null = null;
    try {
      response = await postTev1(batch.request);
      latencies.push(response.ms);
      if (response.status !== 200) {
        errors.push(`HTTP ${response.status}: ${response.text.slice(0, 200)}`);
      }
    } catch (error) {
      errors.push(errorMessage(error));
    }
    for (const [question, id] of Object.entries(batch.itemIdByQuestion)) {
      const item = expectedById.get(id);
      if (!item) continue;
      judgements.push({
        id,
        expected: item.keep,
        probability: response && response.status === 200 ? readNoul(response.json, question) : null,
        latencyMs: response?.ms ?? 0,
      });
    }
    log(`${index + 1}/${batches.length} 完了（${response?.ms ?? "-"}ms）`);
    if (errors.length > 0 && index === 0) {
      tev1Hint(log, errors[0]);
      break;
    }
  }
  const summary = summarize(judgements, threshold());
  const verdict = decideVerdict(summary.accuracy);
  const totalMs = latencies.reduce((sum, ms) => sum + ms, 0);
  const latency = {
    requests: latencies.length,
    totalMs,
    meanMs: latencies.length === 0 ? 0 : Math.round(totalMs / latencies.length),
    maxMs: latencies.length === 0 ? 0 : Math.max(...latencies),
  };
  results.tev1 = { model, threshold: threshold(), summary, verdict, latency, errors, judgements };
  log(
    `正答率 ${(summary.accuracy * 100).toFixed(1)}%（${summary.correct}/${summary.judged}，失敗 ${summary.failed}件）`,
  );
  log(`判定: ${verdict}`);
  log(`1リクエストの平均 ${latency.meanMs}ms，最大 ${latency.maxMs}ms`);
  const wrong = judgements.filter((j) => j.probability !== null && j.probability >= threshold() !== j.expected);
  renderTable(
    "tev1-result",
    ["id", "用語", "正解", "英語のまま残す確率", "文"],
    wrong.map((j) => {
      const item = expectedById.get(j.id);
      return [
        j.id,
        item?.term ?? "",
        j.expected ? "残す" : "訳す",
        (j.probability ?? 0).toFixed(2),
        item?.sentence ?? "",
      ];
    }),
  );
});

element("placeholder-run").addEventListener("click", async () => {
  const log = logger("placeholder-log");
  const keepTermsBySentence = new Map<string, string[]>();
  for (const item of items) {
    if (!item.keep) continue;
    keepTermsBySentence.set(item.sentence, [...(keepTermsBySentence.get(item.sentence) ?? []), item.term]);
  }
  const sentences = [...keepTermsBySentence.entries()];
  try {
    const instance = await getTranslator(log);
    let baselineKept = 0;
    let baselineTotal = 0;
    for (const [sentence, terms] of sentences) {
      const translated = await instance.translate(sentence);
      baselineTotal += terms.length;
      baselineKept += terms.filter((term) => translated.includes(term)).length;
    }
    log(`置き換えなしで英語のまま残った用語: ${baselineKept}/${baselineTotal}`);
    const formats: Record<string, unknown>[] = [];
    for (const format of PLACEHOLDER_FORMATS) {
      let intact = 0;
      let total = 0;
      const samples: Record<string, string>[] = [];
      for (const [sentence, terms] of sentences) {
        const masked = mask(sentence, terms, format);
        const translated = await instance.translate(masked.text);
        total += masked.tokens.length;
        intact += countIntact(translated, masked.tokens);
        if (samples.length < 3) {
          samples.push({ masked: masked.text, translated, restored: unmask(translated, masked.tokens) });
        }
      }
      formats.push({ id: format.id, intact, total, rate: total === 0 ? 0 : intact / total, samples });
      log(`${format.id}: ${intact}/${total}`);
    }
    results.placeholder = {
      sentences: sentences.length,
      baseline: { kept: baselineKept, total: baselineTotal },
      formats,
    };
    renderTable(
      "placeholder-result",
      ["書式", "崩れずに残った数", "割合", "例（復元後）"],
      formats.map((f) => [
        String(f.id),
        `${f.intact}/${f.total}`,
        `${((f.rate as number) * 100).toFixed(1)}%`,
        ((f.samples as Record<string, string>[])[0]?.restored ?? "") as string,
      ]),
    );
  } catch (error) {
    results.placeholder = { error: errorMessage(error) };
    log(`エラー: ${errorMessage(error)}`);
  }
});

const DOWNLOAD_URL_LIFETIME_MS = 60_000;

function resultsJson(): string {
  results.savedAt = new Date().toISOString();
  return JSON.stringify(results, null, 2);
}

element("download").addEventListener("click", () => {
  const json = resultsJson();
  element<HTMLTextAreaElement>("results-json").value = json;
  const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `spike-results-${Date.now()}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), DOWNLOAD_URL_LIFETIME_MS);
  element<HTMLParagraphElement>("save-status").textContent =
    `${link.download} のダウンロードを始めた．保存されなければ，下の欄の中身をコピーする`;
});

element("show-json").addEventListener("click", () => {
  element<HTMLTextAreaElement>("results-json").value = resultsJson();
});

element("copy-json").addEventListener("click", async () => {
  const textarea = element<HTMLTextAreaElement>("results-json");
  if (textarea.value === "") {
    textarea.value = resultsJson();
  }
  try {
    await navigator.clipboard.writeText(textarea.value);
    element<HTMLParagraphElement>("save-status").textContent = "結果のJSONをクリップボードにコピーした";
  } catch (error) {
    textarea.select();
    element<HTMLParagraphElement>("save-status").textContent =
      `コピーに失敗した（${errorMessage(error)}）．欄を選択したので，⌘Cでコピーする`;
  }
});
