// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { extractHeadwords, glossaryPattern, glossarySurfaces, glossaryUrls, loadGlossary } from "../lib/glossary";
import { translatePage } from "../lib/translate-page";

const K8S_GLOSSARY = `<html><head><title>Glossary | Kubernetes</title></head><body>
<nav><ul><li><a href="/docs/home/">Home</a></li></ul></nav>
<main><h1>Glossary</h1><ul class="glossary-terms">
<li><div class="term-name"><span class="glossary-term-name">Admission Controller</span></div><div class="term-definition"><p>A piece of code.</p></div></li>
<li><div class="term-name"><span class="glossary-term-name">Pod Disruption Budget (PDB)</span></div><div class="term-definition"><p>Limits disruptions.</p></div></li>
<li><div class="term-name"><span class="glossary-term-name">Container</span></div><div class="term-definition"><p>A lightweight image.</p></div></li>
</ul></main></body></html>`;

function docAt(url: string, html: string): Document {
  (window as unknown as { happyDOM: { setURL(url: string): void } }).happyDOM.setURL(url);
  document.documentElement.innerHTML = html;
  return document;
}

describe("extractHeadwords", () => {
  it("見出し語を集め，括弧の中を外し，navの中は除く", () => {
    const page = new DOMParser().parseFromString(K8S_GLOSSARY, "text/html");
    expect(extractHeadwords(page.body, { path: "/docs/reference/glossary/", title: page.title })).toEqual([
      "Admission Controller",
      "Pod Disruption Budget",
      "Container",
    ]);
  });

  it("グロッサリーのページでは，リンクだけの項目も集める", () => {
    const page = new DOMParser().parseFromString(
      '<main><ul><li><a href="/Glossary/Closure">Closure</a></li><li>Read <a href="#">more</a>.</li></ul></main>',
      "text/html",
    );
    expect(extractHeadwords(page.body, { path: "/en-US/docs/Glossary", title: "Glossary" })).toEqual(["Closure"]);
  });
});

describe("glossaryUrls", () => {
  it("同じサイトのglossaryへのリンクから一覧のURLを割り出し，最後に決まったパスを試す", () => {
    const doc = docAt(
      "https://example.com/docs/a/",
      '<body><a href="https://other.example/glossary/">x</a><a href="/en-US/docs/Glossary/HTTP">HTTP</a></body>',
    );
    expect(glossaryUrls(doc)).toEqual([
      "https://example.com/en-US/docs/Glossary",
      "https://example.com/glossary",
      "https://example.com/docs/glossary",
    ]);
  });
});

describe("loadGlossary", () => {
  it("グロッサリーのページでない応答は飛ばし，見出し語のあるページを使う", async () => {
    const doc = docAt(
      "https://kubernetes.io/docs/concepts/",
      '<body><a href="/docs/reference/glossary/?all=true">G</a></body>',
    );
    const glossary = await loadGlossary(
      doc,
      async (url) =>
        url === "https://kubernetes.io/docs/reference/glossary"
          ? { url: "https://kubernetes.io/docs/reference/glossary/", html: K8S_GLOSSARY }
          : null,
      1000,
    );
    expect(glossary).toEqual({
      url: "https://kubernetes.io/docs/reference/glossary/",
      terms: ["Admission Controller", "Pod Disruption Budget", "Container"],
      fetchedAt: 1000,
    });
  });

  it("見つからなければ空の一覧を返す", async () => {
    const doc = docAt("https://example.com/", "<body></body>");
    expect(await loadGlossary(doc, async () => null, 5)).toEqual({ url: null, terms: [], fetchedAt: 5 });
  });
});

describe("glossarySurfaces", () => {
  it("大文字と小文字を区別せず，複数形と空白の違いも含めて，本文の綴りのまま返す", () => {
    const pattern = glossaryPattern(["Container", "Admission Controller"]);
    expect(glossarySurfaces("Run containers via an admission\ncontroller. A Container.", pattern)).toEqual([
      "containers",
      "admission\ncontroller",
      "Container",
    ]);
  });
});

describe("translatePage（サイトのグロッサリー）", () => {
  it("グロッサリーの語は小文字でも残し，辞書の「訳す」を優先する", async () => {
    const doc = docAt("https://kubernetes.io/docs/a/", "<main><p>Each container has a name.</p></main>");
    const sent: string[] = [];
    await translatePage(doc, {
      dictionary: { name: "translate" },
      glossary: ["Container", "Name"],
      judge: async () => ({ reachable: true, probabilities: {} }),
      translate: async (text) => {
        sent.push(text);
        return text.includes("⟦0⟧") ? "各⟦0⟧には名前がある．" : "各コンテナには名前がある．";
      },
      progress: () => {},
    });
    expect(sent).toEqual(["Each container has a name.", "Each ⟦0⟧ has a name."]);
    expect(doc.querySelector("p")?.textContent).toBe("各containerには名前がある．");
  });
});
