import type { TermHit } from "./extract";
import { buildQuestion, KEEP_THRESHOLD, MAX_QUESTIONS, type NoulQuestion, readNoul, type Tev1Request } from "./tev1";

export type Decision = "keep" | "translate";

export type Dictionary = Record<string, Decision>;

export type PlannedRequest = {
  request: Tev1Request;
  termByQuestion: Record<string, string>;
};

export type Tev1Result = {
  reachable: boolean;
  probabilities: Record<string, number | null>;
};

export type FetchLike = (input: string, init: RequestInit) => Promise<{ ok: boolean; json: () => Promise<unknown> }>;

export const OLLAMA_URL = "http://localhost:11434";

export function planRequests(hits: TermHit[], model: string): PlannedRequest[] {
  const bySentence = new Map<string, string[]>();
  const seen = new Set<string>();
  for (const hit of hits) {
    if (seen.has(hit.term)) continue;
    seen.add(hit.term);
    const terms = bySentence.get(hit.sentence) ?? [];
    terms.push(hit.term);
    bySentence.set(hit.sentence, terms);
  }
  const planned: PlannedRequest[] = [];
  for (const [sentence, terms] of bySentence) {
    for (let start = 0; start < terms.length; start += MAX_QUESTIONS) {
      const questions: Record<string, NoulQuestion> = {};
      const termByQuestion: Record<string, string> = {};
      terms.slice(start, start + MAX_QUESTIONS).forEach((term, index) => {
        questions[`t${index}`] = buildQuestion(term);
        termByQuestion[`t${index}`] = term;
      });
      planned.push({ request: { model, state: sentence, questions }, termByQuestion });
    }
  }
  return planned;
}

export async function askTev1(
  hits: TermHit[],
  model: string,
  fetchFn: FetchLike,
  concurrency = 4,
): Promise<Tev1Result> {
  const planned = planRequests(hits, model);
  const probabilities: Record<string, number | null> = {};
  let reachable = true;
  let next = 0;
  async function worker(): Promise<void> {
    while (reachable && next < planned.length) {
      const item = planned[next];
      next += 1;
      if (!item) return;
      let body: unknown = null;
      try {
        const response = await fetchFn(`${OLLAMA_URL}/v1/systemone`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(item.request),
        });
        body = response.ok ? await response.json() : null;
      } catch {
        reachable = false;
        return;
      }
      for (const [name, term] of Object.entries(item.termByQuestion)) probabilities[term] = readNoul(body, name);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, planned.length) }, worker));
  return { reachable, probabilities };
}

export function keepTerms(
  hits: TermHit[],
  dictionary: Dictionary,
  probabilities: Record<string, number | null>,
  threshold = KEEP_THRESHOLD,
): string[] {
  const keep = new Set<string>();
  for (const { term } of hits) {
    const decided = dictionary[term];
    if (decided === "keep") keep.add(term);
    if (decided !== undefined) continue;
    const probability = probabilities[term];
    if (typeof probability === "number" && probability >= threshold) keep.add(term);
  }
  for (const [term, decided] of Object.entries(dictionary)) if (decided === "keep") keep.add(term);
  return [...keep];
}

export function undecided(hits: TermHit[], dictionary: Dictionary): TermHit[] {
  return hits.filter((hit) => dictionary[hit.term] === undefined);
}
