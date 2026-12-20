import type { TermHit } from "./extract";
import type { Tev1Result } from "./judge";

export type JudgeMessage = { type: "judge"; hits: TermHit[] };

export type JudgeReply = Tev1Result;

export function isJudgeMessage(message: unknown): message is JudgeMessage {
  return (
    typeof message === "object" &&
    message !== null &&
    (message as { type?: unknown }).type === "judge" &&
    Array.isArray((message as { hits?: unknown }).hits)
  );
}
