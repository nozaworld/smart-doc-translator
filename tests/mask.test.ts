// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { extractBlocks } from "../lib/extract";
import { applyNodes, isIntactApplied, maskBlock, restoreNodes, revert } from "../lib/mask";

function firstBlock(html: string) {
  const container = document.createElement("div");
  container.innerHTML = html;
  const block = extractBlocks(container)[0];
  if (!block) throw new Error("ブロックがない");
  return { container, block };
}

describe("maskBlock", () => {
  it("codeを先に，残す語を後に番号を振って置き換える", () => {
    const { block } = firstBlock("<p>Call  <code>useState</code> in a\n Pod.</p>");
    const masked = maskBlock(block.segments, ["Pod"]);
    expect(masked.text).toBe("Call ⟦0⟧ in a ⟦1⟧.");
    expect(masked.codes.map((code) => code.surface)).toEqual(["useState"]);
    expect(masked.terms).toEqual([{ token: "⟦1⟧", surface: "Pod" }]);
  });
});

describe("restoreNodes", () => {
  it("codeは複製し，残す語は文字列に戻す", () => {
    const { block } = firstBlock("<p>Call <code>useState</code> in a Pod.</p>");
    const masked = maskBlock(block.segments, ["Pod"]);
    const nodes = restoreNodes("⟦1⟧の中で⟦0⟧を呼ぶ．", masked, document);
    const holder = document.createElement("p");
    for (const node of nodes ?? []) holder.append(node);
    expect(holder.innerHTML).toBe("Podの中で<code>useState</code>を呼ぶ．");
  });

  it("プレースホルダが崩れたらnullを返す", () => {
    const { block } = firstBlock("<p>Call <code>useState</code> in a Pod.</p>");
    const masked = maskBlock(block.segments, ["Pod"]);
    expect(restoreNodes("ポッドの中で⟦0⟧を呼ぶ．", masked, document)).toBeNull();
  });
});

describe("applyNodes・revert", () => {
  it("ブロックの中身を置き換え，入れ子のリストは残し，元に戻せる", () => {
    const { container, block } = firstBlock("<ul><li>Parent <b>item</b><ul><li>Child</li></ul></li></ul>");
    const before = container.innerHTML;
    const applied = applyNodes(block, [document.createTextNode("親の項目")]);
    expect(container.innerHTML).toBe('<ul><li>親の項目<b hidden="">item</b><ul><li>Child</li></ul></li></ul>');
    revert(applied);
    expect(container.innerHTML).toBe(before);
  });
});

describe("maskBlock（隣り合う語）", () => {
  it("空白1つで隣り合う残す語を1つのプレースホルダにまとめる", () => {
    const { block } = firstBlock("<p>Identify the version on Linux Nodes with cgroup v2.</p>");
    const masked = maskBlock(block.segments, ["Linux", "Nodes", "cgroup", "v2"]);
    expect(masked.text).toBe("Identify the version on ⟦1⟧ with ⟦0⟧.");
    expect(masked.terms).toEqual([
      { token: "⟦0⟧", surface: "cgroup v2" },
      { token: "⟦1⟧", surface: "Linux Nodes" },
    ]);
  });

  it("codeと隣り合う語はまとめない", () => {
    const { block } = firstBlock("<p>Run <code>kubectl</code> Pod now.</p>");
    expect(maskBlock(block.segments, ["Pod"]).text).toBe("Run ⟦0⟧ ⟦1⟧ now.");
  });
});

describe("isIntactApplied", () => {
  it("隠した原文が書き換えられたら，崩れたとみなす", () => {
    const { container, block } = firstBlock("<p>Logs are kept.</p>");
    document.body.append(container);
    const seen = new WeakSet<Node>(block.ownNodes);
    const inserted = [document.createTextNode("ログは残る．")];
    for (const node of inserted) seen.add(node);
    const applied = applyNodes(block, inserted);
    const known = (node: Node) => seen.has(node);
    expect(isIntactApplied(applied, known)).toBe(true);
    const original = block.ownNodes[0];
    if (original) original.textContent = "Logs are deleted.";
    expect(isIntactApplied(applied, known)).toBe(false);
  });

  it("知らないノードが足されたら，崩れたとみなす", () => {
    const { container, block } = firstBlock("<p>Logs are kept.</p>");
    document.body.append(container);
    const seen = new WeakSet<Node>(block.ownNodes);
    const applied = applyNodes(block, []);
    block.element.prepend(document.createTextNode("The cache is cleared. "));
    expect(isIntactApplied(applied, (node) => seen.has(node))).toBe(false);
  });
});
