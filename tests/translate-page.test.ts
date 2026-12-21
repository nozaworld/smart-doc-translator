// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { extractBlocks } from "../lib/extract";
import { revert } from "../lib/mask";
import { translateBlock, translatePage, withArticles } from "../lib/translate-page";

function page(html: string): Document {
  document.body.innerHTML = html;
  return document;
}

function fakeTranslator(table: Record<string, string>): {
  translate: (text: string) => Promise<string>;
  sent: string[];
} {
  const sent: string[] = [];
  return {
    sent,
    translate: async (text) => {
      sent.push(text);
      const result = table[text];
      if (result === undefined) throw new Error(`想定外の入力: ${text}`);
      return result;
    },
  };
}

function firstBlock(html: string) {
  const block = extractBlocks(page(html).body)[0];
  if (!block) throw new Error("ブロックがない");
  return block;
}

function html(nodes: ChildNode[] | null): string {
  const holder = document.createElement("div");
  for (const node of nodes ?? []) holder.append(node);
  return holder.innerHTML;
}

describe("translateBlock", () => {
  it("codeだけを置き換えて訳し，残す語が訳文に残っていればその訳を使う", async () => {
    const block = firstBlock("<p>The <code>kubernetes</code> service uses the HTTPS endpoint.</p>");
    const fake = fakeTranslator({
      "The ⟦0⟧ service uses the HTTPS endpoint.": "⟦0⟧サービスはHTTPSエンドポイントを使う．",
    });
    const nodes = await translateBlock(block, ["HTTPS"], fake.translate, document);
    expect(fake.sent).toHaveLength(1);
    expect(html(nodes)).toBe("<code>kubernetes</code>サービスはHTTPSエンドポイントを使う．");
  });

  it("訳された語だけをプレースホルダにして訳し直す", async () => {
    const block = firstBlock("<p>Pods use the API server.</p>");
    const fake = fakeTranslator({
      "Pods use the API server.": "ポッドはAPIサーバーを使う．",
      "The ⟦0⟧ use the API server.": "⟦0⟧はAPIサーバーを使う．",
    });
    const nodes = await translateBlock(block, ["Pod", "API"], fake.translate, document);
    expect(html(nodes)).toBe("PodsはAPIサーバーを使う．");
  });

  it("崩れたら残す語をすべてプレースホルダにして訳す", async () => {
    const block = firstBlock("<p>Pods use the API server.</p>");
    const fake = fakeTranslator({
      "Pods use the API server.": "ポッドはAPIサーバーを使う．",
      "The ⟦0⟧ use the API server.": "⟦0⟧と⟦0⟧はAPIサーバー．",
      "The ⟦0⟧ use the ⟦1⟧ server.": "⟦0⟧は⟦1⟧サーバーを使う．",
    });
    const nodes = await translateBlock(block, ["Pod", "API"], fake.translate, document);
    expect(html(nodes)).toBe("PodsはAPIサーバーを使う．");
  });

  it("どれも崩れたら，プレースホルダの崩れていない訳を使う", async () => {
    const block = firstBlock("<p>Pods use the API server.</p>");
    const fake = fakeTranslator({
      "Pods use the API server.": "ポッドはAPIサーバーを使う．",
      "The ⟦0⟧ use the API server.": "崩れた訳",
      "The ⟦0⟧ use the ⟦1⟧ server.": "崩れた訳",
    });
    expect(html(await translateBlock(block, ["Pod", "API"], fake.translate, document))).toBe(
      "ポッドはAPIサーバーを使う．",
    );
  });

  it("codeのプレースホルダがどの訳でも崩れたらnullを返す", async () => {
    const block = firstBlock("<p>Run <code>kubectl</code> now.</p>");
    const fake = fakeTranslator({ "Run ⟦0⟧ now.": "今すぐ実行する．" });
    expect(await translateBlock(block, [], fake.translate, document)).toBeNull();
  });

  it("見出しは先頭に#を付けて訳し，訳文の#を外す", async () => {
    const block = firstBlock("<h2>About cgroup v2</h2>");
    const fake = fakeTranslator({ "# About cgroup v2": "# cgroup v2 について" });
    expect(html(await translateBlock(block, ["v2"], fake.translate, document))).toBe("cgroup v2 について");
  });
});

describe("translatePage", () => {
  it("大文字の語とcodeを残し，codeに現れる小文字の語はtev1で判定し，元に戻せる", async () => {
    const doc = page(
      "<nav><p>Home Menu</p></nav><main><p>Run <code>kubectl</code> on the Pod and Service with kubectl.</p><pre>ignored</pre></main>",
    );
    const asked: string[] = [];
    const fake = fakeTranslator({
      "Run ⟦0⟧ on the Pod and Service with kubectl.": "Podとサービスでkubectlの⟦0⟧を実行する．",
    });
    const result = await translatePage(doc, {
      dictionary: { Service: "translate" },
      judge: async (hits) => {
        asked.push(...hits.map((hit) => hit.term));
        return { reachable: true, probabilities: { kubectl: 0.95 } };
      },
      translate: fake.translate,
      progress: () => {},
    });
    expect(asked).toEqual(["kubectl"]);
    expect(result).toMatchObject({ translated: 1, failed: 0, reachable: true });
    expect(doc.querySelector("main p")?.innerHTML).toBe(
      'Podとサービスでkubectlの<code>kubectl</code>を実行する．<code hidden="">kubectl</code>',
    );
    for (const applied of result.applied) revert(applied);
    expect(doc.querySelector("main p")?.innerHTML).toBe(
      "Run <code>kubectl</code> on the Pod and Service with kubectl.",
    );
  });

  it("見出しでも大文字の語を残し，先頭の語は次の語も大文字なら残す", async () => {
    const doc = page("<main><h1>Cluster Architecture</h1><h2>About cgroup v2</h2><h2>The Kubernetes API</h2></main>");
    const fake = fakeTranslator({
      "# Cluster Architecture": "# クラスター アーキテクチャ",
      "# ⟦0⟧": "# ⟦0⟧",
      "# About cgroup v2": "# cgroup v2 について",
      "# The Kubernetes API": "# Kubernetes API",
    });
    await translatePage(doc, {
      dictionary: {},
      judge: async () => ({ reachable: true, probabilities: {} }),
      translate: fake.translate,
      progress: () => {},
      concurrency: 1,
    });
    expect([...doc.querySelectorAll("h1, h2")].map((h) => h.textContent)).toEqual([
      "Cluster Architecture",
      "cgroup v2 について",
      "Kubernetes API",
    ]);
  });

  it("codeのプレースホルダが崩れたブロックは原文のまま残す", async () => {
    const doc = page("<main><p>Run <code>kubectl</code> now.</p></main>");
    const result = await translatePage(doc, {
      dictionary: {},
      judge: async () => ({ reachable: true, probabilities: {} }),
      translate: async () => "今すぐ実行する．",
      progress: () => {},
    });
    expect(result).toMatchObject({ translated: 0, failed: 1 });
    expect(doc.querySelector("main p")?.textContent).toBe("Run kubectl now.");
  });

  it("Ollamaに届かないことを返す", async () => {
    const doc = page("<main><p>Use <code>props</code> to pass props.</p></main>");
    const result = await translatePage(doc, {
      dictionary: {},
      judge: async () => ({ reachable: false, probabilities: {} }),
      translate: async () => "⟦0⟧でpropsを渡す．",
      progress: () => {},
    });
    expect(result).toMatchObject({ translated: 1, reachable: false });
  });
});

describe("withArticles", () => {
  it("文頭のプレースホルダの後に小文字の語が続くときだけ，前にTheを付ける", () => {
    expect(withArticles("⟦0⟧ that wish to connect. ⟦1⟧ runs. A ⟦2⟧ is here. ⟦3⟧ Server")).toBe(
      "The ⟦0⟧ that wish to connect. The ⟦1⟧ runs. A ⟦2⟧ is here. ⟦3⟧ Server",
    );
  });
});

describe("translateBlock（文ごと）", () => {
  it("訳文に残す語が原文と同じ回数あるかで確かめる", async () => {
    const block = firstBlock("<p>Signal handlers can be async. Use async Signal handlers.</p>");
    const fake = fakeTranslator({
      "Signal handlers can be async.": "シグナル ハンドラは非同期にできる．",
      "The ⟦0⟧ handlers can be async.": "⟦0⟧ハンドラは非同期にできる．",
      "Use async Signal handlers.": "非同期のSignalハンドラを使う．",
    });
    expect(html(await translateBlock(block, ["Signal"], fake.translate, document))).toBe(
      "Signalハンドラは非同期にできる．非同期のSignalハンドラを使う．",
    );
  });

  it("日本語のない訳は訳されなかったとみなし，どの訳し方でも訳せなければその文だけ英語のまま残す", async () => {
    const block = firstBlock(
      "<p>The handler cannot return a value. See Async handlers and Workflow docs for guidelines.</p>",
    );
    const english = "See Async handlers and Workflow docs for guidelines.";
    const fake = fakeTranslator({
      "The handler cannot return a value.": "ハンドラは値を返せない．",
      [english]: english,
      "See ⟦1⟧ handlers and ⟦0⟧ docs for guidelines.": "See ⟦1⟧ handlers and ⟦0⟧ docs for guidelines.",
      "See ⟦0⟧ handlers and Workflow docs for guidelines.": "See ⟦0⟧ handlers and Workflow docs for guidelines.",
      "See Async handlers and ⟦0⟧ docs for guidelines.": "See Async handlers and ⟦0⟧ docs for guidelines.",
    });
    expect(html(await translateBlock(block, ["Async", "Workflow"], fake.translate, document))).toBe(
      `ハンドラは値を返せない．${english}`,
    );
  });

  it("戻したプレースホルダと英数字の間に空白を入れる", async () => {
    const block = firstBlock("<p>Use durable <code>workflow.sleep</code> Timers here.</p>");
    const fake = fakeTranslator({ "Use durable ⟦0⟧ Timers here.": "ここで耐久性のある⟦0⟧Timersを使う．" });
    expect(html(await translateBlock(block, ["Timers"], fake.translate, document))).toBe(
      "ここで耐久性のある<code>workflow.sleep</code> Timersを使う．",
    );
  });
});

describe("translateBlock（番号と崩れたプレースホルダ）", () => {
  it("隣り合う語をまとめても，次の文の番号が重ならない", async () => {
    const block = firstBlock("<p>Unlike Local Activities, it runs. The Worker stops.</p>");
    const fake = fakeTranslator({
      "Unlike Local Activities, it runs.": "ローカル アクティビティとは異なり，動く．",
      "Unlike ⟦1⟧, it runs.": "⟦1⟧とは異なり，動く．",
      "The Worker stops.": "ワーカーが止まる．",
      "The ⟦2⟧ stops.": "⟦2⟧が止まる．",
    });
    expect(html(await translateBlock(block, ["Local", "Activities", "Worker"], fake.translate, document))).toBe(
      "Local Activitiesとは異なり，動く．Workerが止まる．",
    );
  });

  it("番号の抜けた⟦ ⟧が足された訳は崩れたとみなす", async () => {
    const block = firstBlock("<p>The Activity must Heartbeat now.</p>");
    const fake = fakeTranslator({
      "The Activity must Heartbeat now.": "アクティビティは今ハートビートする．",
      "The ⟦1⟧ must ⟦0⟧ now.": "⟦1⟧は今⟦0⟧ ⟦ ⟧にする．",
      "The ⟦0⟧ must Heartbeat now.": "今ハートビートする．",
      "The Activity must ⟦0⟧ now.": "アクティビティは今する．",
    });
    expect(html(await translateBlock(block, ["Activity", "Heartbeat"], fake.translate, document))).toBe(
      "アクティビティは今ハートビートする．",
    );
  });
});

describe("translateBlock（崩れた語を外す）", () => {
  it("すべて置き換えて崩れた語だけを外して訳し直し，訳された語が少ない訳を選ぶ", async () => {
    const block = firstBlock("<p>The Activity must Heartbeat in a Workflow.</p>");
    const fake = fakeTranslator({
      "The Activity must Heartbeat in a Workflow.": "ワークフロー内のアクティビティはハートビートする．",
      "The ⟦1⟧ must ⟦0⟧ in a ⟦2⟧.": "⟦2⟧内の⟦1⟧は⟦0⟧で⟦0⟧する．",
      "The ⟦0⟧ must Heartbeat in a ⟦1⟧.": "⟦1⟧内の⟦0⟧はハートビートする．",
    });
    expect(html(await translateBlock(block, ["Activity", "Heartbeat", "Workflow"], fake.translate, document))).toBe(
      "Workflow内のActivityはハートビートする．",
    );
  });
});

describe("translateBlock（余分な⟦ ⟧のとき1語ずつ外す）", () => {
  it("崩れた語が分からなければ，1語ずつ外して訳し直す", async () => {
    const block = firstBlock("<p>The Activity must Heartbeat in a Workflow.</p>");
    const fake = fakeTranslator({
      "The Activity must Heartbeat in a Workflow.": "ワークフロー内のアクティビティはハートビートする．",
      "The ⟦1⟧ must ⟦0⟧ in a ⟦2⟧.": "⟦2⟧内の⟦1⟧は⟦0⟧ ⟦ ⟧する．",
      "The ⟦0⟧ must Heartbeat in a ⟦1⟧.": "⟦1⟧内の⟦0⟧はハートビートする．",
      "The ⟦0⟧ must ⟦1⟧ in a Workflow.": "ワークフロー内の⟦0⟧は⟦1⟧する．",
      "The Activity must ⟦0⟧ in a ⟦1⟧.": "⟦1⟧内のアクティビティは⟦0⟧する．",
    });
    expect(html(await translateBlock(block, ["Activity", "Heartbeat", "Workflow"], fake.translate, document))).toBe(
      "Workflow内のActivityはハートビートする．",
    );
  });
});

describe("translatePage（残す語だけのブロック）", () => {
  it("パスだけのリンクの段落は訳さず，リンクもそのまま残す", async () => {
    document.body.innerHTML =
      '<main><p><a href="#x">typescript-sandbox/src/workflows/cancellation/workflows.ts</a></p></main>';
    const fake = fakeTranslator({});
    const result = await translatePage(document, {
      dictionary: {},
      judge: async () => ({ reachable: true, probabilities: {} }),
      translate: fake.translate,
      progress: () => {},
    });
    expect(result.failed).toBe(0);
    expect(result.translated).toBe(0);
    expect(document.querySelector("p")?.innerHTML).toBe(
      '<a href="#x">typescript-sandbox/src/workflows/cancellation/workflows.ts</a>',
    );
  });
});

describe("translatePage（訳し済みのブロックを飛ばす）", () => {
  it("isDoneのブロックは訳さず，訳したブロックの原文と訳文をmarkDoneに渡す", async () => {
    const doc = page("<main><p>Start the server first.</p><p>Stop the server later.</p></main>");
    const seen = new WeakSet<Node>();
    const first = doc.querySelector("p")?.firstChild;
    if (!first) throw new Error("段落がない");
    seen.add(first);
    const translator = fakeTranslator({ "Stop the server later.": "後でサーバーを止める．" });
    const result = await translatePage(doc, {
      dictionary: {},
      judge: async () => ({ reachable: true, probabilities: {} }),
      translate: translator.translate,
      progress: () => {},
      isDone: (block) => block.ownNodes.every((node) => seen.has(node)),
      markDone: (nodes) => {
        for (const node of nodes) seen.add(node);
      },
    });
    expect(translator.sent).toEqual(["Stop the server later."]);
    expect(result.translated).toBe(1);
    const second = doc.querySelectorAll("p")[1];
    expect(second?.textContent).toBe("後でサーバーを止める．");
    expect(Array.from(second?.childNodes ?? []).every((node) => seen.has(node))).toBe(true);
  });
});
