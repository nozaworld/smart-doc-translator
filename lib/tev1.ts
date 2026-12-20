export type NoulQuestion = {
  type: "noul";
  instructions: string;
  criteria: { true: string; false: string };
};

export type Tev1Request = {
  model: string;
  state: string;
  questions: Record<string, NoulQuestion>;
};

export const MAX_QUESTIONS = 64;

export const KEEP_THRESHOLD = 0.85;

export function buildQuestion(term: string): NoulQuestion {
  return {
    type: "noul",
    instructions: `When this sentence from software documentation is translated into Japanese for developers, should the term "${term}" stay in its original English spelling?`,
    criteria: {
      true: "Keep the English spelling, as Japanese developers usually do for product names, API names, class names, and resource kinds.",
      false:
        "Translate it into Japanese words or katakana, as is usual for general terms that have an established Japanese translation.",
    },
  };
}

export function readNoul(response: unknown, questionName: string): number | null {
  if (typeof response !== "object" || response === null) return null;
  const answers = (response as { answers?: unknown }).answers;
  if (typeof answers !== "object" || answers === null) return null;
  const answer = (answers as Record<string, unknown>)[questionName];
  if (typeof answer === "number") return answer;
  if (typeof answer !== "object" || answer === null) return null;
  const noul = (answer as { noul?: unknown }).noul;
  return typeof noul === "number" ? noul : null;
}
