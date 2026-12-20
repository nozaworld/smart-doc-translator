import { describe, expect, it } from "vitest";
import { countIntact, mask, PLACEHOLDER_FORMATS, type PlaceholderFormat, unmask } from "../spike/placeholder";

const bracket = PLACEHOLDER_FORMATS.find((f) => f.id === "white-square-bracket") as PlaceholderFormat;

describe("mask", () => {
  it("replaces whole-word occurrences and keeps the surface form", () => {
    const result = mask("Pods run on a Node. A Podcast is unrelated.", ["Pod", "Node"], bracket);
    expect(result.text).toBe("⟦1⟧ run on a ⟦0⟧. A Podcast is unrelated.");
    expect(result.tokens).toEqual([
      { token: "⟦0⟧", surface: "Node" },
      { token: "⟦1⟧", surface: "Pods" },
    ]);
  });

  it("masks longer terms first so they are not split", () => {
    const result = mask("The Fetch API uses fetch.", ["Fetch", "Fetch API"], bracket);
    expect(result.text).toBe("The ⟦0⟧ uses fetch.");
  });
});

describe("unmask", () => {
  it("restores every token", () => {
    const { text, tokens } = mask("A Pod and a Service.", ["Pod", "Service"], bracket);
    expect(unmask(text, tokens)).toBe("A Pod and a Service.");
    expect(unmask("⟦1⟧は⟦0⟧を選ぶ。", tokens)).toBe("PodはServiceを選ぶ。");
  });
});

describe("countIntact", () => {
  it("counts tokens that appear exactly once in the translation", () => {
    const { tokens } = mask("A Pod and a Service.", ["Pod", "Service"], bracket);
    expect(countIntact("⟦0⟧と⟦1⟧", tokens)).toBe(2);
    expect(countIntact("⟦0⟧と[1]", tokens)).toBe(1);
    expect(countIntact("⟦0⟧と⟦0⟧", tokens)).toBe(0);
  });
});

describe("PLACEHOLDER_FORMATS", () => {
  it("produces distinct tokens per format", () => {
    for (const format of PLACEHOLDER_FORMATS) {
      expect(format.make(0)).not.toBe(format.make(1));
    }
  });
});
