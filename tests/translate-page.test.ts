// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { revert } from "../lib/mask";
import { translatePage } from "../lib/translate-page";

function page(html: string): Document {
  document.body.innerHTML = html;
  return document;
}

describe("translatePage", () => {
  it("判定した語とcodeを残して訳し，元に戻せる", async () => {
    const doc = page(
      "<nav><p>Home Menu</p></nav><main><p>Run <code>kubectl</code> on the Pod and Service.</p><pre>ignored</pre></main>",
    );
    const asked: string[] = [];
    const result = await translatePage(doc, {
      dictionary: { Service: "translate" },
      judge: async (hits) => {
        asked.push(...hits.map((hit) => hit.term));
        return { reachable: true, probabilities: { Pod: 0.95 } };
      },
      translate: async (text) => {
        expect(text).toBe("Run ⟦0⟧ on the ⟦1⟧ and Service.");
        return "⟦1⟧とサービスで⟦0⟧を実行する．";
      },
      progress: () => {},
    });
    expect(asked).toEqual(["Pod"]);
    expect(result).toMatchObject({ translated: 1, failed: 0, reachable: true });
    expect(doc.querySelector("main p")?.innerHTML).toBe("Podとサービスで<code>kubectl</code>を実行する．");
    for (const applied of result.applied) revert(applied);
    expect(doc.querySelector("main p")?.innerHTML).toBe("Run <code>kubectl</code> on the Pod and Service.");
  });

  it("プレースホルダが崩れたブロックは原文のまま残す", async () => {
    const doc = page("<main><p>Create a Pod now.</p></main>");
    const result = await translatePage(doc, {
      dictionary: { Pod: "keep" },
      judge: async () => ({ reachable: true, probabilities: {} }),
      translate: async () => "ポッドを今作る．",
      progress: () => {},
    });
    expect(result).toMatchObject({ translated: 0, failed: 1 });
    expect(doc.querySelector("main p")?.textContent).toBe("Create a Pod now.");
  });

  it("Ollamaに届かないことを返す", async () => {
    const doc = page("<main><p>Create a Deployment now.</p></main>");
    const result = await translatePage(doc, {
      dictionary: {},
      judge: async () => ({ reachable: false, probabilities: {} }),
      translate: async () => "Deploymentを今作る．",
      progress: () => {},
    });
    expect(result).toMatchObject({ translated: 1, reachable: false });
  });
});
