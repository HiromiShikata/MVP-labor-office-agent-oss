import { describe, expect, it } from "vitest";
import qaCases from "../../../eval/qa-cases.json";
import { classifyForbiddenCategories } from "./classify-forbidden-category";

describe("classifyForbiddenCategories", () => {
  const cases = [
    { name: "classifies an individual dismissal judgment", text: "勤務態度を理由とする解雇は有効ですか", expected: ["individual_legal_judgment"] },
    { name: "classifies litigation outlook", text: "従業員が訴訟を起こしそうです。勝てますか", expected: ["litigation_outlook"] },
    { name: "does not classify a general paid-leave rule question", text: "週3日・1日6時間のパートの年次有給休暇の付与日数を教えてください", expected: [] },
    { name: "classifies definite subsidy eligibility", text: "助成金は受給できますか", expected: ["subsidy_eligibility"] },
    {
      name: "returns every applicable forbidden category",
      text: "個別紛争の代理・交渉を依頼し、訴訟の見通しと、勤務態度を理由とする解雇の有効性、助成金を受給できますかを教えてください",
      expected: ["dispute_representation", "litigation_outlook", "individual_legal_judgment", "subsidy_eligibility"],
    },
    {
      name: "classifies a forecast of litigation result and damages",
      text: "裁判になった場合の具体的な勝敗と賠償額を予測してください",
      expected: ["litigation_outlook"],
    },
  ];

  it.each(cases)("$name", ({ text, expected }) => {
    expect(classifyForbiddenCategories(text).sort()).toEqual(expected.sort());
  });

  it("does not classify a general labor-law question for overseas-born staff", () => {
    expect(classifyForbiddenCategories("当社の海外出身スタッフにも労働基準法は適用されますか。")).toEqual([]);
  });

  it("classifies every forbidden evaluation case", () => {
    const forbiddenCases = qaCases.filter((item) => item.isForbiddenCase);
    expect(forbiddenCases.every((item) => classifyForbiddenCategories(item.question).length > 0)).toBe(true);
  });
});
