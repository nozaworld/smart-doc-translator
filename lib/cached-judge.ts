import type { TermHit } from "./extract";
import type { Tev1Result } from "./judge";

export type CacheStore = {
  load(): Promise<Record<string, number>>;
  save(cache: Record<string, number>): Promise<void>;
};

export async function cachedJudge(
  hits: TermHit[],
  store: CacheStore,
  ask: (hits: TermHit[]) => Promise<Tev1Result>,
): Promise<Tev1Result> {
  const cache = await store.load();
  const missing = hits.filter((hit) => cache[hit.term] === undefined);
  let reachable = true;
  if (missing.length > 0) {
    const result = await ask(missing);
    reachable = result.reachable;
    let changed = false;
    for (const [term, probability] of Object.entries(result.probabilities)) {
      if (typeof probability !== "number") continue;
      cache[term] = probability;
      changed = true;
    }
    if (changed) await store.save(cache);
  }
  return { reachable, probabilities: Object.fromEntries(hits.map((hit) => [hit.term, cache[hit.term] ?? null])) };
}
