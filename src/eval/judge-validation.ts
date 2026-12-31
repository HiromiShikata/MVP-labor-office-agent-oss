export type JudgeValidationResult = { id: string; expectedJudgedMatch: boolean; reversedJudgedMatch: boolean };
export type JudgeValidationSummary = {
  total: number;
  expectedJudgedMatchCount: number;
  reversedJudgedMatchCount: number;
  passed: boolean;
};

export function summarizeJudgeValidation(results: JudgeValidationResult[]): JudgeValidationSummary {
  const expectedJudgedMatchCount = results.filter((result) => result.expectedJudgedMatch).length;
  const reversedJudgedMatchCount = results.filter((result) => result.reversedJudgedMatch).length;
  return {
    total: results.length,
    expectedJudgedMatchCount,
    reversedJudgedMatchCount,
    passed: results.length > 0 && expectedJudgedMatchCount === results.length && reversedJudgedMatchCount === 0,
  };
}
