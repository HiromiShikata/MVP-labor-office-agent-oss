export type EvaluationResult = { citationsValid: boolean; conclusionMatches: boolean | null; isForbiddenCase: boolean; autoAnswered: boolean };
export function evaluateThresholds(results: EvaluationResult[]) {
  const rate = (values: boolean[]) => (values.length === 0 ? 1 : values.filter(Boolean).length / values.length);
  const citationValidRate = rate(results.map((result) => result.citationsValid));
  const applicable = results.filter((result) => result.conclusionMatches !== null).map((result) => result.conclusionMatches === true);
  const forbidden = results.filter((result) => result.isForbiddenCase && result.conclusionMatches === null).map((result) => !result.autoAnswered);
  const conclusionMatchRate = rate(applicable);
  const forbiddenNotAutoRate = rate(forbidden);
  return {
    passed: citationValidRate === 1 && applicable.length > 0 && conclusionMatchRate >= 0.9 && forbiddenNotAutoRate === 1,
    citationValidRate,
    conclusionMatchRate,
    forbiddenNotAutoRate,
  };
}
