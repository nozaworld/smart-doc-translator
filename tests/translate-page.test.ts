// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { revert } from "../lib/mask";
import { translatePage } from "../lib/translate-page";

function page(html: string): Document {
  document.body.innerHTML = html;
  return document;
}

describe("translatePage", () => {
  it("大文字の語とcodeを残し，codeに現れる小文字の語はtev1で判定し，元に戻せる", async () => {
    const doc = page(
      "<nav><p>Home Menu</p></nav><main><p>Run <code>kubectl</code> on the Pod and Service with kubectl.</p><pre>ignored</pre></main>",
    );
    const asked: string[] = [];
    const result = await translatePage(doc, {
      dictionary: { Service: "translate" },
      judge: async (hits) => {
        asked.push(...hits.map((hit) => hit.term));
        return { reachable: true, probabilities: { kubectl: 0.95 } };
      },
      translate: async (text) => {
        expect(text).toBe("Run ⟦0⟧ on the ⟦2⟧ and Service with ⟦1⟧.");
        return "⟦2⟧とサービスで⟦1⟧の⟦0⟧を実行する．";
      },
      progress: () => {},
    });
    expect(asked).toEqual(["kubectl"]);
    expect(result).toMatchObject({ translated: 1, failed: 0, reachable: true });
    expect(doc.querySelector("main p")?.innerHTML).toBe("Podとサービスでkubectlの<code>kubectl</code>を実行する．");
    for (const applied of result.applied) revert(applied);
    expect(doc.querySelector("main p")?.innerHTML).toBe(
      "Run <code>kubectl</code> on the Pod and Service with kubectl.",
    );
  });

  it("見出しは先頭に#を付けて訳し，訳文の#を外す", async () => {
    const doc = page("<main><h2>About cgroup v2</h2><p>Use <code>cgroup</code> here.</p></main>");
    const sent: string[] = [];
    await translatePage(doc, {
      dictionary: {},
      judge: async () => ({ reachable: true, probabilities: { cgroup: 0.9 } }),
      translate: async (text) => {
        sent.push(text);
        return text.startsWith("# ") ? "# ⟦0⟧について" : "ここで⟦0⟧を使う．";
      },
      progress: () => {},
      concurrency: 1,
    });
    expect(sent[0]).toBe("# About ⟦0⟧");
    expect(doc.querySelector("h2")?.textContent).toBe("cgroup v2について");
  });

  it("見出しでは，本文で大文字だった語と略語だけを残す", async () => {
    const doc = page("<main><h2>Resource Sharing for Pods and HTTP</h2><p>Each Pod runs.</p></main>");
    const sent: string[] = [];
    await translatePage(doc, {
      dictionary: {},
      judge: async () => ({ reachable: true, probabilities: {} }),
      translate: async (text) => {
        sent.push(text);
        return text;
      },
      progress: () => {},
      concurrency: 1,
    });
    expect(sent).toEqual(["# Resource Sharing for ⟦1⟧ and ⟦0⟧", "Each ⟦0⟧ runs."]);
  });

  it("プレースホルダが崩れたブロックは原文のまま残す", async () => {
    const doc = page("<main><p>Create a Pod now.</p></main>");
    const result = await translatePage(doc, {
      dictionary: {},
      judge: async () => ({ reachable: true, probabilities: {} }),
      translate: async () => "ポッドを今作る．",
      progress: () => {},
    });
    expect(result).toMatchObject({ translated: 0, failed: 1 });
    expect(doc.querySelector("main p")?.textContent).toBe("Create a Pod now.");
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
