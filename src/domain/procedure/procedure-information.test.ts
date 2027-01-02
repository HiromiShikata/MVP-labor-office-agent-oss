import { describe, expect, it } from "vitest";
import { isProcedureInformationAnswer, listProcedureInformation, procedureDeadlineRule } from "./procedure-information";

const acquisition = "social_insurance_acquisition";
const informationValueOf = (fieldKey: string, values: Record<string, unknown>) =>
  listProcedureInformation(acquisition, values).find((item) => item.fieldKey === fieldKey)?.value;

describe("listProcedureInformation", () => {
  it("lists every accepted field with a null value when nothing is known", () => {
    const items = listProcedureInformation(acquisition, {});
    expect(items.map((item) => item.fieldKey)).toEqual([
      "displayName",
      "birthDate",
      "gender",
      "hiredOn",
      "monthlyPayYen",
      "employmentType",
      "applicableInsurance",
      "address",
      "pensionOrPersonalNumber",
      "hasDependents",
    ]);
    expect(items.map((item) => item.value)).toEqual(Array(10).fill(null));
  });

  it.each([
    { name: "a text value", fieldKey: "displayName", stored: "架空花子", expected: "架空花子" },
    { name: "a numeric pay", fieldKey: "monthlyPayYen", stored: 320000, expected: "320000" },
    { name: "an empty string as missing", fieldKey: "address", stored: "", expected: null },
    { name: "null as missing", fieldKey: "birthDate", stored: null, expected: null },
  ])("returns $name", ({ fieldKey, stored, expected }) => {
    expect(informationValueOf(fieldKey, { [fieldKey]: stored })).toBe(expected);
  });

  it.each([
    { name: "an unsupported prefecture", prefecture: "東京", expectedItem: { fieldKey: "prefecture", value: null } },
    { name: "a supported prefecture", prefecture: "東京都", expectedItem: undefined },
  ])("lists $name as expected", ({ prefecture, expectedItem }) => {
    const items = listProcedureInformation(acquisition, { prefecture });
    if (expectedItem) {
      expect(items.find((item) => item.fieldKey === "prefecture")).toMatchObject(expectedItem);
    }
    expect(items.some((item) => item.fieldKey === "prefecture")).toBe(expectedItem !== undefined);
  });

  it("gives an unsupported prefecture the full information shape", () => {
    const items = listProcedureInformation(acquisition, { prefecture: "東京" });
    const regularItem = items.find((item) => item.fieldKey === "displayName");
    if (!regularItem) throw new Error("displayName item is missing");
    const regularKeys = Object.keys(regularItem).sort();
    const prefectureItem = items.find((item) => item.fieldKey === "prefecture");

    expect(items.map((item) => Object.keys(item).sort())).toEqual(items.map(() => regularKeys));
    expect(prefectureItem?.value).toBeNull();
    expect(prefectureItem?.label).toEqual(expect.any(String));
    expect(prefectureItem?.label).not.toBe("");
    expect(prefectureItem?.options).toEqual(expect.any(Array));
  });

  it("masks the pension or personal number except its last 4 characters", () => {
    expect(informationValueOf("pensionOrPersonalNumber", { pensionOrPersonalNumber: "123456789012" })).toMatch(/^[^0-9A-Za-z]+9012$/);
  });
});

describe("isProcedureInformationAnswer", () => {
  it.each([
    { fieldKey: "displayName", answer: "架空花子", accepted: true },
    { fieldKey: "birthDate", answer: "1990-04-02", accepted: true },
    { fieldKey: "gender", answer: "女性", accepted: true },
    { fieldKey: "hiredOn", answer: "2027-01-13", accepted: true },
    { fieldKey: "monthlyPayYen", answer: "320000", accepted: true },
    { fieldKey: "employmentType", answer: "正社員", accepted: true },
    { fieldKey: "address", answer: "東京都港区架空町1-2-3", accepted: true },
    { fieldKey: "pensionOrPersonalNumber", answer: "123456789012", accepted: true },
    { fieldKey: "hasDependents", answer: "なし", accepted: true },
    { fieldKey: "hasDependents", answer: "あり", accepted: true },
    { fieldKey: "hasDependents", answer: "yes", accepted: false },
    { fieldKey: "gender", answer: "不明な値", accepted: false },
    { fieldKey: "birthDate", answer: "1990/04/02", accepted: false },
    { fieldKey: "hiredOn", answer: "2027-13-45", accepted: false },
    { fieldKey: "monthlyPayYen", answer: "三十万", accepted: false },
    { fieldKey: "monthlyPayYen", answer: 320000, accepted: false },
    { fieldKey: "unknownField", answer: "value", accepted: false },
  ])("$fieldKey $answer accepted: $accepted", ({ fieldKey, answer, accepted }) => {
    expect(isProcedureInformationAnswer(fieldKey, answer)).toBe(accepted);
  });
});

describe("procedureDeadlineRule", () => {
  it("states a rule for the acquisition procedure", () => {
    expect(procedureDeadlineRule(acquisition)).toEqual(expect.any(String));
  });
});

describe("procedure information boundaries", () => {
  it("returns no fields or deadline for an unknown procedure kind", () => {
    expect(listProcedureInformation("unknown", { displayName: "ignored" })).toEqual([]);
    expect(procedureDeadlineRule("unknown")).toBeNull();
  });

  it("accepts an empty answer and rejects non-string or unknown answers", () => {
    expect(isProcedureInformationAnswer("displayName", "")).toBe(true);
    expect(isProcedureInformationAnswer("displayName", null)).toBe(false);
    expect(isProcedureInformationAnswer("unknown", "")).toBe(false);
  });
});
