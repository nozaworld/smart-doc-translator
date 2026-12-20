import { describe, expect, it } from "vitest";
import { buildQuestion, readNoul } from "../lib/tev1";

describe("buildQuestion", () => {
  it("語を質問の文に入れる", () => {
    expect(buildQuestion("Pod").instructions).toContain('"Pod"');
  });
});

describe("readNoul", () => {
  it("answersのnoulを読む", () => {
    expect(readNoul({ answers: { t0: { type: "noul", noul: 0.9 } } }, "t0")).toBe(0.9);
  });

  it("数値の答えも読む", () => {
    expect(readNoul({ answers: { t0: 0.2 } }, "t0")).toBe(0.2);
  });

  it("形が違えばnullを返す", () => {
    expect(readNoul({ answers: {} }, "t0")).toBeNull();
    expect(readNoul("x", "t0")).toBeNull();
  });
});
