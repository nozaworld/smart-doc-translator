// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { blockText, codeWords, extractBlocks, findCandidates, findRuleTerms, splitSentences } from "../lib/extract";

function root(html: string): HTMLElement {
  const container = document.createElement("div");
  container.innerHTML = html;
  return container;
}

describe("extractBlocks", () => {
  it("段落とインラインのcodeを取り出す", () => {
    const blocks = extractBlocks(root("<p>Call <code>useState</code> at the <em>top level</em>.</p>"));
    expect(blocks).toHaveLength(1);
    const segments = blocks[0]?.segments ?? [];
    expect(segments.map((segment) => segment.kind)).toEqual(["text", "code", "text", "text", "text"]);
    expect(blockText(segments)).toBe("Call useState at the top level.");
  });

  it("preとnavの中，英字のないブロックを除く", () => {
    const blocks = extractBlocks(
      root("<pre><p>code</p></pre><nav><li>Home page</li></nav><p>日本語だけ</p><p>Kept text</p>"),
    );
    expect(blocks.map((block) => blockText(block.segments))).toEqual(["Kept text"]);
  });

  it("入れ子のリストは，入れ子より前の部分だけを親のブロックにする", () => {
    const blocks = extractBlocks(root("<ul><li>Parent item<ul><li>Child item</li></ul></li></ul>"));
    expect(blocks.map((block) => blockText(block.segments).trim())).toEqual(["Parent item", "Child item"]);
    expect(blocks[0]?.ownNodes).toHaveLength(1);
  });
});

describe("splitSentences", () => {
  it("文末の記号と次の大文字で区切る", () => {
    expect(splitSentences("A Pod runs. It has containers! Done")).toEqual([
      "A Pod runs.",
      "It has containers!",
      "Done",
    ]);
  });
});

describe("findRuleTerms", () => {
  it("URLと識別子を拾う", () => {
    expect(
      findRuleTerms(
        "See https://kubernetes.io/docs. Use useEffect, ReplicaSet, max_retries, fetch() and Array.prototype.map here.",
      ),
    ).toEqual([
      "https://kubernetes.io/docs",
      "useEffect",
      "ReplicaSet",
      "max_retries",
      "fetch()",
      "Array.prototype.map",
    ]);
  });
});

describe("findCandidates", () => {
  it("文中の大文字で始まる語と略語を拾い，文頭の語とルールの語を除く", () => {
    const hits = findCandidates("The Pod sends an HTTP request. A Deployment manages a ReplicaSet.");
    expect(hits).toEqual([
      { term: "Pod", sentence: "The Pod sends an HTTP request." },
      { term: "HTTP", sentence: "The Pod sends an HTTP request." },
      { term: "Deployment", sentence: "A Deployment manages a ReplicaSet." },
    ]);
  });

  it("追加の語は小文字でも拾う", () => {
    expect(findCandidates("Pass props to the child.", new Set(["props"])).map((hit) => hit.term)).toEqual(["props"]);
  });
});

describe("codeWords", () => {
  it("1語だけのcodeの中身を集める", () => {
    const blocks = extractBlocks(root("<p>Read <code>props</code> and <code>a + b</code>.</p>"));
    expect([...codeWords(blocks)]).toEqual(["props"]);
  });
});
