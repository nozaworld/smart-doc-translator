import { describe, expect, it } from "vitest";
import { isIntact, maskTerms } from "../lib/placeholder";

describe("maskTerms", () => {
  it("長い語から順に，複数形も含めて置き換える", () => {
    const masked = maskTerms("Pods and PodTemplates", ["Pod", "PodTemplate"]);
    expect(masked.text).toBe("⟦1⟧ and ⟦0⟧");
    expect(masked.tokens).toEqual([
      { token: "⟦0⟧", surface: "PodTemplates" },
      { token: "⟦1⟧", surface: "Pods" },
    ]);
  });

  it("番号の始まりを指定できる", () => {
    expect(maskTerms("a Pod", ["Pod"], 3).text).toBe("a ⟦3⟧");
  });
});

describe("isIntact", () => {
  it("どのプレースホルダもちょうど1回現れるかを見る", () => {
    const tokens = [{ token: "⟦0⟧", surface: "Pod" }];
    expect(isIntact("⟦0⟧を作る", tokens)).toBe(true);
    expect(isIntact("⟦0⟧と⟦0⟧", tokens)).toBe(false);
    expect(isIntact("ポッド", tokens)).toBe(false);
  });
});
