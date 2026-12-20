import { describe, expect, it } from "vitest";
import { askTev1, type FetchLike, keepTerms, planRequests, undecided } from "../lib/judge";
import { MAX_QUESTIONS } from "../lib/tev1";

const hits = [
  { term: "Pod", sentence: "A Pod runs." },
  { term: "HTTP", sentence: "A Pod runs." },
  { term: "Pod", sentence: "Another Pod." },
  { term: "Service", sentence: "A Service routes." },
];

describe("planRequests", () => {
  it("同じ語は1回だけ聞き，文ごとにまとめる", () => {
    const planned = planRequests(hits, "tev1");
    expect(planned.map((item) => [item.request.state, Object.values(item.termByQuestion)])).toEqual([
      ["A Pod runs.", ["Pod", "HTTP"]],
      ["A Service routes.", ["Service"]],
    ]);
  });

  it("1リクエストの質問を64問までに分ける", () => {
    const many = Array.from({ length: MAX_QUESTIONS + 1 }, (_, i) => ({ term: `T${i}`, sentence: "S." }));
    expect(planRequests(many, "tev1").map((item) => Object.keys(item.request.questions).length)).toEqual([
      MAX_QUESTIONS,
      1,
    ]);
  });
});

describe("askTev1", () => {
  it("応答の確率を語ごとに集める", async () => {
    const fetchFn: FetchLike = async (_input, init) => {
      const request = JSON.parse(String(init.body)) as { questions: Record<string, unknown> };
      const answers = Object.fromEntries(Object.keys(request.questions).map((name) => [name, { noul: 0.9 }]));
      return { ok: true, json: async () => ({ answers }) };
    };
    const result = await askTev1(hits, "tev1", fetchFn);
    expect(result).toEqual({ reachable: true, probabilities: { Pod: 0.9, HTTP: 0.9, Service: 0.9 } });
  });

  it("Ollamaに届かなければreachableをfalseにする", async () => {
    const fetchFn: FetchLike = async () => {
      throw new TypeError("Failed to fetch");
    };
    expect((await askTev1(hits, "tev1", fetchFn)).reachable).toBe(false);
  });
});

describe("keepTerms", () => {
  it("辞書を優先し，残りはしきい値で決める", () => {
    const kept = keepTerms(hits, { HTTP: "translate", Ingress: "keep" }, { Pod: 0.86, HTTP: 0.99, Service: 0.5 });
    expect(kept.sort()).toEqual(["Ingress", "Pod"]);
  });
});

describe("undecided", () => {
  it("辞書にない語だけを残す", () => {
    expect(undecided(hits, { Pod: "keep" }).map((hit) => hit.term)).toEqual(["HTTP", "Service"]);
  });
});
