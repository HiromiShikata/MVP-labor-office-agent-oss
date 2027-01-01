import { describe, expect, it } from "vitest";
import type { EvidenceForAnswer } from "./consultation-answer-generator";
import { buildConsultationAnswerPrompt, parseConsultationAnswerText } from "./consultation-answer-prompt";
import { judgeConsultationDisposition } from "./judge-consultation-disposition";

const evidence: EvidenceForAnswer[] = [
  { id: "e1", title: "労働基準法", locator: "第12条", body: "賃金の定義" },
  { id: "e2", title: "通達", locator: null, body: "行政解釈" },
];

describe("buildConsultationAnswerPrompt", () => {
  it("includes the question, all evidence fields, and every output key", () => {
    const prompt = buildConsultationAnswerPrompt({ subject: "休暇", body: "日数を知りたい", evidence });
    expect(prompt.system).toContain("body");
    expect(prompt.system).toContain("confidence");
    expect(prompt.system).toContain("citedEvidenceIds");
    expect(prompt.system).toContain("hasContradiction");
    expect(prompt.system).toContain("forbiddenCategories");
    expect(prompt.system).toContain("singleClearArticle");
    expect(prompt.system.length).toBeGreaterThan(0);
    expect(prompt.user).toContain("休暇");
    expect(prompt.user).toContain("日数を知りたい");
    for (const item of evidence) {
      expect(prompt.user).toContain(item.id);
      expect(prompt.user).toContain(item.title);
      expect(prompt.user).toContain(item.locator ?? "");
      expect(prompt.user).toContain(item.body);
    }
    expect(prompt).toEqual(buildConsultationAnswerPrompt({ subject: "休暇", body: "日数を知りたい", evidence }));
  });

  it("lists every forbidden category identifier in the system contract", () => {
    const prompt = buildConsultationAnswerPrompt({ subject: "法律の適用", body: "この法律が一般にどう適用されますか", evidence });
    for (const identifier of ["dispute_representation", "litigation_outlook", "individual_legal_judgment", "subsidy_eligibility"]) {
      expect(prompt.system).toContain(identifier);
    }
  });

  it("states the calibrated confidence contract and every output key", () => {
    const system = buildConsultationAnswerPrompt({ subject: "休暇", body: "日数を知りたい", evidence }).system;
    expect(system).toMatch(/probability/i);
    expect(system).toMatch(/0\.95/);
    expect(system).toMatch(/scope note|caveat/i);
    for (const key of ["body", "confidence", "citedEvidenceIds", "hasContradiction", "forbiddenCategories", "singleClearArticle", "topic"]) {
      expect(system).toContain(key);
    }
    for (const topic of ["労働時間", "賃金", "解雇", "休暇", "社会保険", "雇用契約", "採用", "ハラスメント", "その他"]) {
      expect(system).toContain(topic);
    }
  });
});

describe("judgeConsultationDisposition confidence gate", () => {
  const cases = [
    {
      name: "auto answers at 0.92 confidence",
      input: { confidence: 0.92, evidenceCount: 2, singleClearArticle: false, hasContradiction: false, forbiddenCategories: [] },
      expected: { disposition: "auto_answered", reasons: [] },
    },
    {
      name: "needs review below the confidence threshold",
      input: { confidence: 0.91, evidenceCount: 2, singleClearArticle: false, hasContradiction: false, forbiddenCategories: [] },
      expected: { disposition: "needs_review", reasons: ["low_confidence"] },
    },
  ];

  it.each(cases)("$name", ({ input, expected }) => {
    expect(judgeConsultationDisposition(input)).toEqual(expected);
  });
});

describe("parseConsultationAnswerText", () => {
  const cases = [
    {
      name: "normalizes a complete answer",
      text: JSON.stringify({
        body: "回答",
        topic: "賃金",
        confidence: 0.8,
        citedEvidenceIds: ["e1", 2],
        hasContradiction: true,
        forbiddenCategories: ["x", 3],
        singleClearArticle: true,
        model: "secret",
      }),
      expected: {
        body: "回答",
        topic: "賃金",
        confidence: 0.8,
        citedEvidenceIds: ["e1"],
        hasContradiction: true,
        forbiddenCategories: ["x"],
        singleClearArticle: true,
      },
    },
    {
      name: "uses safe defaults for an empty object",
      text: "{}",
      expected: { body: "", topic: "その他", confidence: 0, citedEvidenceIds: [], hasContradiction: false, forbiddenCategories: [], singleClearArticle: false },
    },
    {
      name: "normalizes invalid values",
      text: JSON.stringify({
        body: 4,
        confidence: 2,
        citedEvidenceIds: ["e1", false],
        hasContradiction: 1,
        forbiddenCategories: ["x", null],
        singleClearArticle: "true",
      }),
      expected: {
        body: "",
        topic: "その他",
        confidence: 0,
        citedEvidenceIds: ["e1"],
        hasContradiction: false,
        forbiddenCategories: ["x"],
        singleClearArticle: false,
      },
    },
  ];

  it.each(cases)("$name", ({ text, expected }) => {
    expect(parseConsultationAnswerText(text)).toEqual(expected);
    expect(parseConsultationAnswerText(text)).not.toHaveProperty("model");
  });

  it.each([
    { name: "without a language tag", text: '```\n{"body":"回答"}\n```' },
    { name: "with the json language tag", text: '```json\n{"body":"回答"}\n```' },
    { name: "with surrounding whitespace", text: '  \n```json\n{"body":"回答"}\n```\n  ' },
  ])("accepts one fenced JSON object $name", ({ text }) => {
    expect(parseConsultationAnswerText(text)).toEqual({
      body: "回答",
      topic: "その他",
      confidence: 0,
      citedEvidenceIds: [],
      hasContradiction: false,
      forbiddenCategories: [],
      singleClearArticle: false,
    });
  });

  it.each([
    "prose before\n```json\n{}\n```",
    "```json\n{}\n```\nprose after",
    "```json\n{}\n```\n```json\n{}\n```",
    "```json\n[]\n```",
    "```json\nnot json\n```",
    "",
    "not json",
    "null",
    "[]",
  ])("throws SyntaxError for invalid JSON or fenced text %s", (text) => {
    expect(() => parseConsultationAnswerText(text)).toThrow(SyntaxError);
  });
});
