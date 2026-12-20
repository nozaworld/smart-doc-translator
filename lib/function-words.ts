export const FUNCTION_WORDS: ReadonlySet<string> = new Set(
  [
    "a an the this that these those it its they them their there here",
    "i me my we us our you your he him his she her who whom whose which what",
    "and or but nor so yet if then else when whenever while where wherever why how",
    "because since unless until although though whether once after before",
    "of in on at by for with without from to into onto upon about above below",
    "over under between among through during against within across along around",
    "per via than as like near off out up down",
    "is are was were be been being am do does did done has have had having",
    "can could will would shall should may might must",
    "not no yes all any some each every both either neither none many much more most",
    "few less least other another such same own only also just even still already",
    "very too quite rather however therefore thus otherwise instead",
    "see note tip warning caution important example examples e.g i.e etc",
    "first second third next last finally then now today",
  ]
    .join(" ")
    .split(/\s+/),
);

export function isFunctionWord(word: string): boolean {
  return FUNCTION_WORDS.has(word.toLowerCase());
}
