// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { blockText, codeWords, extractBlocks, findRuleTerms, scanTerms, splitSentences } from "../lib/extract";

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

describe("scanTerms", () => {
  it("文中の大文字で始まる語と略語はcapitalizedに，codeに現れる小文字の語は候補にする", () => {
    const scanned = scanTerms(
      "The Pod sends an HTTP request with props. HTTP is used by a ReplicaSet and I.",
      new Set(["props"]),
    );
    expect(scanned.capitalized).toEqual(["Pod", "HTTP"]);
    expect(scanned.candidates).toEqual([{ term: "props", sentence: "The Pod sends an HTTP request with props." }]);
  });
});

describe("codeWords", () => {
  it("1語だけのcodeの中身を集める", () => {
    const blocks = extractBlocks(root("<p>Read <code>props</code> and <code>a + b</code>.</p>"));
    expect([...codeWords(blocks)]).toEqual(["props"]);
  });
});

describe("findRuleTerms（版の表記）", () => {
  it("v2やv1.25を拾う", () => {
    expect(findRuleTerms("Use cgroup v2 since v1.25, not dev2.")).toEqual(["v2", "v1.25"]);
  });
});

describe("scanTerms（見出し）", () => {
  it("見出しの先頭の語は，次の語も大文字のときだけ残す", () => {
    expect(scanTerms("Cluster Architecture", new Set(), true).capitalized).toEqual(["Cluster", "Architecture"]);
    expect(scanTerms("About cgroup v2", new Set(), true).capitalized).toEqual([]);
    expect(scanTerms("The Kubernetes API", new Set(), true).capitalized).toEqual(["Kubernetes", "API"]);
    expect(scanTerms("Cluster Architecture", new Set(), false).capitalized).toEqual(["Architecture"]);
  });
});

describe("extractBlocks（グロッサリーの見出し語）", () => {
  it("Kubernetesのグロッサリーの見出し語はcodeと同じく残す", () => {
    const blocks = extractBlocks(
      root(
        '<ul class="glossary-terms"><li><div class="term-name"><span class="glossary-term-name">Admission Controller</span></div><div class="term-definition"><p>A piece of code.</p></div></li></ul>',
      ),
    );
    expect(blocks.map((block) => block.segments.map((segment) => segment.kind))).toEqual([["code"], ["text"]]);
  });

  it("dtのブロックは訳さず，dfnはcodeと同じく残す", () => {
    const blocks = extractBlocks(root("<dl><dt>Pod</dt><dd>A <dfn>Pod</dfn> is a group of containers.</dd></dl>"));
    expect(blocks.map((block) => block.element.tagName)).toEqual(["DD"]);
    expect(blocks[0]?.segments.map((segment) => segment.kind)).toEqual(["text", "code", "text"]);
  });

  it("長いdfnは見出し語として扱わない", () => {
    const blocks = extractBlocks(root("<p><dfn>one two three four five six seven</dfn> is long.</p>"));
    expect(blocks[0]?.segments.map((segment) => segment.kind)).toEqual(["text", "text"]);
  });

  it("グロッサリーのページでは，リンク1つだけの短い項目と，各語のページのh1を訳さない", () => {
    const html =
      '<h1>Closure</h1><ul><li><a href="#">Closure</a></li><li>See <a href="#">this page</a> for more.</li></ul>';
    const blocks = extractBlocks(root(html), { path: "/en-US/docs/Glossary/Closure", title: "Closure - MDN" });
    expect(blocks.map((block) => blockText(block.segments))).toEqual(["See this page for more."]);
    const other = extractBlocks(root(html), { path: "/docs/guide", title: "Guide" });
    expect(other).toHaveLength(3);
  });
});

describe("scanTerms（機能語とコロン）", () => {
  it("大文字でも機能語は残さず，コロンの後の語は文頭として扱う", () => {
    const scanned = scanTerms("There are two ways: The Update was rejected. See the Signal docs: Create a Pod.");
    expect(scanned.capitalized).toEqual(["Update", "Signal", "Pod"]);
  });
});

describe("findRuleTerms（ファイルのパス）", () => {
  it("スラッシュが2つ以上か，拡張子で終わるパスと，拡張子のあるファイル名を残す", () => {
    expect(findRuleTerms("typescript-sandbox/src/workflows/cancellation/workflows.ts")).toContain(
      "typescript-sandbox/src/workflows/cancellation/workflows.ts",
    );
    expect(findRuleTerms("Edit src/index.ts and docs/design/pipeline.md.")).toEqual(
      expect.arrayContaining(["src/index.ts", "docs/design/pipeline.md"]),
    );
    expect(findRuleTerms("Open my-config.yaml first.")).toContain("my-config.yaml");
    expect(findRuleTerms("Use read/write access and/or caching.")).toEqual([]);
  });
});
