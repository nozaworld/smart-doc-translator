export type EvalItem = {
  id: string;
  source: string;
  sentence: string;
  term: string;
  keep: boolean;
  note?: string;
};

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

export type Tev1Batch = {
  request: Tev1Request;
  itemIdByQuestion: Record<string, string>;
};

export type Judgement = {
  id: string;
  expected: boolean;
  probability: number | null;
  latencyMs: number;
};

export type Summary = {
  total: number;
  judged: number;
  failed: number;
  correct: number;
  accuracy: number;
  truePositive: number;
  falsePositive: number;
  trueNegative: number;
  falseNegative: number;
};

export type Verdict = "tev1" | "tev1-with-dictionary" | "fallback";

export const MAX_QUESTIONS = 64;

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

export function buildBatches(items: EvalItem[], model: string): Tev1Batch[] {
  const bySentence = new Map<string, EvalItem[]>();
  for (const item of items) {
    const group = bySentence.get(item.sentence) ?? [];
    group.push(item);
    bySentence.set(item.sentence, group);
  }
  const batches: Tev1Batch[] = [];
  for (const [sentence, group] of bySentence) {
    for (let start = 0; start < group.length; start += MAX_QUESTIONS) {
      const chunk = group.slice(start, start + MAX_QUESTIONS);
      const questions: Record<string, NoulQuestion> = {};
      const itemIdByQuestion: Record<string, string> = {};
      chunk.forEach((item, index) => {
        const name = `t${index}`;
        questions[name] = buildQuestion(item.term);
        itemIdByQuestion[name] = item.id;
      });
      batches.push({ request: { model, state: sentence, questions }, itemIdByQuestion });
    }
  }
  return batches;
}

export function readNoul(response: unknown, questionName: string): number | null {
  if (typeof response !== "object" || response === null) {
    return null;
  }
  const answers = (response as { answers?: unknown }).answers;
  if (typeof answers !== "object" || answers === null) {
    return null;
  }
  const answer = (answers as Record<string, unknown>)[questionName];
  if (typeof answer === "number") {
    return answer;
  }
  if (typeof answer !== "object" || answer === null) {
    return null;
  }
  const noul = (answer as { noul?: unknown }).noul;
  return typeof noul === "number" ? noul : null;
}

export function summarize(judgements: Judgement[], threshold = 0.5): Summary {
  let truePositive = 0;
  let falsePositive = 0;
  let trueNegative = 0;
  let falseNegative = 0;
  let failed = 0;
  for (const judgement of judgements) {
    if (judgement.probability === null) {
      failed += 1;
      continue;
    }
    const predicted = judgement.probability >= threshold;
    if (predicted && judgement.expected) truePositive += 1;
    else if (predicted && !judgement.expected) falsePositive += 1;
    else if (!predicted && !judgement.expected) trueNegative += 1;
    else falseNegative += 1;
  }
  const judged = judgements.length - failed;
  const correct = truePositive + trueNegative;
  return {
    total: judgements.length,
    judged,
    failed,
    correct,
    accuracy: judged === 0 ? 0 : correct / judged,
    truePositive,
    falsePositive,
    trueNegative,
    falseNegative,
  };
}

export function decideVerdict(accuracy: number): Verdict {
  if (accuracy >= 0.9) return "tev1";
  if (accuracy >= 0.8) return "tev1-with-dictionary";
  return "fallback";
}
