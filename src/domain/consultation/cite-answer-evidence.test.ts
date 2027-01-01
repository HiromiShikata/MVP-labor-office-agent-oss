import { describe, expect, it } from "vitest";
import { citeAnswerEvidence } from "./cite-answer-evidence";

const evidenceIds = ["322AC0000000049-34-1", "322AC0000000049-34-3", "322AC0000000049-32-2"];
const id341 = "322AC0000000049-34-1";
const id343 = "322AC0000000049-34-3";
const id322 = "322AC0000000049-32-2";
const defaultCitedEvidenceIds = [id341, id343];

type Case = {
  name: string;
  body: string;
  citedEvidenceIds?: string[];
  expectedBody: string;
  expectedCitedEvidenceIds?: string[];
};

const cases: Case[] = [
  {
    name: "full-width colon inside full-width parentheses",
    body: "と定められています（証拠：322AC0000000049-34-1）。",
    expectedBody: "と定められています[1]。",
  },
  { name: "half-width colon after the label", body: "ものとされています（証拠: 322AC0000000049-34-3）。", expectedBody: "ものとされています[2]。" },
  { name: "half-width parentheses", body: "と定められています(証拠: 322AC0000000049-34-1)。", expectedBody: "と定められています[1]。" },
  { name: "evidenceId label", body: "ものとされています（evidenceId: 322AC0000000049-34-3）。", expectedBody: "ものとされています[2]。" },
  { name: "two ids separated by 読点", body: "定めがあります（証拠：322AC0000000049-34-1、322AC0000000049-34-3）。", expectedBody: "定めがあります[1][2]。" },
  {
    name: "two ids separated by a half-width comma",
    body: "定めがあります(証拠: 322AC0000000049-34-1, 322AC0000000049-34-3)。",
    expectedBody: "定めがあります[1][2]。",
  },
  { name: "the same article cited twice", body: "A（証拠：322AC0000000049-34-1）。B（証拠：322AC0000000049-34-1）。", expectedBody: "A[1]。B[1]。" },
  { name: "an evidence id retrieved but not cited is removed", body: "定めがあります（証拠：322AC0000000049-32-2）。", expectedBody: "定めがあります。" },
  { name: "an evidence id outside the retrieved list is removed", body: "休憩があります（証拠：322AC0000000049-99-9）。", expectedBody: "休憩があります。" },
  { name: "the article name before the marker stays", body: "労働基準法第34条（証拠：322AC0000000049-34-1）では", expectedBody: "労働基準法第34条[1]では" },
  {
    name: "the article name inside the same parentheses stays",
    body: "定めがあります（第34条、証拠：322AC0000000049-34-3）。",
    expectedBody: "定めがあります（第34条）[2]。",
  },
  { name: "label followed by a colon without parentheses", body: "証拠：322AC0000000049-34-1により", expectedBody: "[1]により" },
  { name: "bare evidence id in the sentence", body: "322AC0000000049-34-3により", expectedBody: "[2]により" },
  { name: "a body without any marker is unchanged", body: "労働基準法第34条では休憩が必要です。", expectedBody: "労働基準法第34条では休憩が必要です。" },
  {
    name: "numbers follow the cited order, not the retrieval order",
    body: "定めがあります（証拠：322AC0000000049-34-3）。",
    citedEvidenceIds: [id343, id341],
    expectedBody: "定めがあります[1]。",
    expectedCitedEvidenceIds: [id343, id341],
  },
  {
    name: "a cited id listed twice is numbered once",
    body: "定めがあります（証拠：322AC0000000049-34-3）。",
    citedEvidenceIds: [id341, id341, id343],
    expectedBody: "定めがあります[2]。",
    expectedCitedEvidenceIds: [id341, id343],
  },
  {
    name: "a cited id outside the retrieved list is dropped",
    body: "定めがあります（証拠：322AC0000000049-34-1）。",
    citedEvidenceIds: ["322AC0000000049-99-9", id341],
    expectedBody: "定めがあります[1]。",
    expectedCitedEvidenceIds: [id341],
  },
  {
    name: "a retrieved id that is cited stays numbered even when the body does not mention it",
    body: "定めがあります（証拠：322AC0000000049-34-3）。",
    citedEvidenceIds: [id341, id343, id322],
    expectedBody: "定めがあります[2]。",
    expectedCitedEvidenceIds: [id341, id343, id322],
  },
];

describe("citeAnswerEvidence", () => {
  it("replaces every citation marker with the number of its cited evidence and drops the ids that are not cited", () => {
    for (const testCase of cases) {
      const result = citeAnswerEvidence({
        body: testCase.body,
        citedEvidenceIds: testCase.citedEvidenceIds ?? defaultCitedEvidenceIds,
        evidenceIds,
      });
      expect(result.body, testCase.name).toBe(testCase.expectedBody);
      expect(result.citedEvidenceIds, testCase.name).toEqual(testCase.expectedCitedEvidenceIds ?? defaultCitedEvidenceIds);
      expect(result.body, testCase.name).not.toContain("322AC");
      expect(result.body, testCase.name).not.toContain("証拠");
    }
  });
});
