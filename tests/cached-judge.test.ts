import { describe, expect, it } from "vitest";
import { type CacheStore, cachedJudge } from "../lib/cached-judge";

function memoryStore(initial: Record<string, number>): CacheStore & { saved: Record<string, number>[] } {
  let cache = { ...initial };
  const saved: Record<string, number>[] = [];
  return {
    saved,
    load: async () => ({ ...cache }),
    save: async (next) => {
      cache = { ...next };
      saved.push(next);
    },
  };
}

describe("cachedJudge", () => {
  it("保存済みの語は聞かず，新しく聞いた語を保存する", async () => {
    const store = memoryStore({ props: 0.9 });
    const asked: string[] = [];
    const result = await cachedJudge(
      [
        { term: "props", sentence: "a" },
        { term: "state", sentence: "b" },
      ],
      store,
      async (hits) => {
        asked.push(...hits.map((hit) => hit.term));
        return { reachable: true, probabilities: { state: 0.3 } };
      },
    );
    expect(asked).toEqual(["state"]);
    expect(result).toEqual({ reachable: true, probabilities: { props: 0.9, state: 0.3 } });
    expect(store.saved).toEqual([{ props: 0.9, state: 0.3 }]);
  });

  it("すべて保存済みならOllamaに聞かない", async () => {
    const result = await cachedJudge([{ term: "props", sentence: "a" }], memoryStore({ props: 0.9 }), async () => {
      throw new Error("呼ばれない想定");
    });
    expect(result.probabilities).toEqual({ props: 0.9 });
  });
});
