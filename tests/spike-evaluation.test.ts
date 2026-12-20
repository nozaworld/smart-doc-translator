import { describe, expect, it } from "vitest";
import evalTerms from "../spike/eval-terms.json";
import {
  buildBatches,
  decideVerdict,
  type EvalItem,
  type Judgement,
  MAX_QUESTIONS,
  readNoul,
  summarize,
} from "../spike/evaluation";

const items: EvalItem[] = [
  { id: "a", source: "s", sentence: "One Pod and one container.", term: "Pod", keep: true },
  { id: "b", source: "s", sentence: "One Pod and one container.", term: "container", keep: false },
  { id: "c", source: "s", sentence: "Another sentence.", term: "sentence", keep: false },
];

describe("buildBatches", () => {
  it("groups items that share a sentence into one request", () => {
    const batches = buildBatches(items, "tev1");
    expect(batches).toHaveLength(2);
    const [first] = batches;
    expect(first?.request.state).toBe("One Pod and one container.");
    expect(Object.keys(first?.request.questions ?? {})).toEqual(["t0", "t1"]);
    expect(first?.itemIdByQuestion).toEqual({ t0: "a", t1: "b" });
    expect(first?.request.questions.t0?.instructions).toContain('"Pod"');
  });

  it("splits a sentence with more terms than the question limit", () => {
    const many: EvalItem[] = Array.from({ length: MAX_QUESTIONS + 1 }, (_, i) => ({
      id: `x${i}`,
      source: "s",
      sentence: "Long.",
      term: `term${i}`,
      keep: false,
    }));
    const batches = buildBatches(many, "tev1");
    expect(batches.map((b) => Object.keys(b.request.questions).length)).toEqual([MAX_QUESTIONS, 1]);
  });
});

describe("readNoul", () => {
  it("reads the probability from an answer object", () => {
    expect(readNoul({ answers: { t0: { noul: 0.8 } } }, "t0")).toBe(0.8);
  });

  it("accepts a bare number as the answer", () => {
    expect(readNoul({ answers: { t0: 0.3 } }, "t0")).toBe(0.3);
  });

  it("returns null for an unexpected shape", () => {
    expect(readNoul({ answers: { t0: { choice: "true" } } }, "t0")).toBeNull();
    expect(readNoul({}, "t0")).toBeNull();
    expect(readNoul(null, "t0")).toBeNull();
  });
});

describe("summarize", () => {
  it("counts the confusion matrix and excludes failed requests from accuracy", () => {
    const judgements: Judgement[] = [
      { id: "1", expected: true, probability: 0.9, latencyMs: 1 },
      { id: "2", expected: false, probability: 0.7, latencyMs: 1 },
      { id: "3", expected: false, probability: 0.1, latencyMs: 1 },
      { id: "4", expected: true, probability: 0.2, latencyMs: 1 },
      { id: "5", expected: true, probability: null, latencyMs: 1 },
    ];
    expect(summarize(judgements)).toEqual({
      total: 5,
      judged: 4,
      failed: 1,
      correct: 2,
      accuracy: 0.5,
      truePositive: 1,
      falsePositive: 1,
      trueNegative: 1,
      falseNegative: 1,
    });
  });
});

describe("decideVerdict", () => {
  it("maps accuracy to the three agreed bands", () => {
    expect(decideVerdict(0.95)).toBe("tev1");
    expect(decideVerdict(0.9)).toBe("tev1");
    expect(decideVerdict(0.85)).toBe("tev1-with-dictionary");
    expect(decideVerdict(0.8)).toBe("tev1-with-dictionary");
    expect(decideVerdict(0.79)).toBe("fallback");
  });
});

describe("eval-terms.json", () => {
  it("has unique ids and terms that appear in their sentences", () => {
    const data = evalTerms as EvalItem[];
    expect(new Set(data.map((item) => item.id)).size).toBe(data.length);
    for (const item of data) {
      expect(item.sentence).toContain(item.term);
    }
  });
});
