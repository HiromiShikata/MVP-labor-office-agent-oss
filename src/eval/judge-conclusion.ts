type ConclusionInput = { expectedConclusion: string; answerBody: string };
const polarity = (value: string): "valid" | "invalid" | "yes" | "no" | null => {
  if (/(無効|違法|いいえ|否)/u.test(value)) return /無効|違法/u.test(value) ? "invalid" : "no";
  if (/(有効(?!期限|性|化)|適法|はい|対象)/u.test(value)) return /有効(?!期限|性|化)|適法/u.test(value) ? "valid" : "yes";
  return null;
};
const keyFacts = (value: string): string[] =>
  [...value.normalize("NFKC").matchAll(/\d[\d,]*(?:\.\d+)?\s*(?:円|日|か月|ヶ月|年|%|％|:\d[\d,]*(?:\.\d+)?)/gu)].map((match) => match[0].replaceAll(" ", ""));
export function judgeConclusion(input: ConclusionInput): boolean {
  const expectedPolarity = polarity(input.expectedConclusion);
  const answerPolarity = polarity(input.answerBody);
  if (expectedPolarity && answerPolarity && expectedPolarity !== answerPolarity) return false;
  if (expectedPolarity && !answerPolarity) return false;
  const answer = input.answerBody.normalize("NFKC").replaceAll(" ", "");
  return keyFacts(input.expectedConclusion).every((fact) => answer.includes(fact));
}
