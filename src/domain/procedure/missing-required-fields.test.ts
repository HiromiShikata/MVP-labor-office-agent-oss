import { describe, expect, it } from "vitest";
import { listMissingRequiredFields } from "./missing-required-fields";

describe("listMissingRequiredFields", () => {
  const complete = {
    name: "山田太郎",
    address: "千葉県千葉市",
    employmentType: "正社員",
    hiredOn: "2027-01-13",
    monthlyPayYen: 320000,
    applicableInsurance: "健康保険・厚生年金保険",
  };
  const cases = [
    { name: "returns no missing fields when all are present", input: complete, expected: [] },
    { name: "lists a missing address", input: { ...complete, address: null }, expected: ["address"] },
    { name: "treats an empty name as missing", input: { ...complete, name: "" }, expected: ["name"] },
    {
      name: "keeps all missing fields in contract order",
      input: { name: null, address: null, employmentType: null, hiredOn: null, monthlyPayYen: null, applicableInsurance: null },
      expected: ["name", "address", "employmentType", "hiredOn", "monthlyPayYen", "applicableInsurance"],
    },
  ];

  it.each(cases)("$name", ({ input, expected }) => {
    expect(listMissingRequiredFields(input)).toEqual(expected);
  });
});
