import { describe, expect, it } from "vitest";
import { parseListQueryString, toListQueryString } from "./list-query";

describe("toListQueryString", () => {
  const cases = [
    { input: {}, expected: "" },
    { input: { empty: "", missing: null, absent: undefined }, expected: "" },
    { input: { q: "相談" }, expected: "?q=%E7%9B%B8%E8%AB%87" },
    { input: { page: 0, limit: 20 }, expected: "?page=0&limit=20" },
    {
      input: { "検索 キー": "相談/確認", ignored: "", page: 0 },
      expected: "?%E6%A4%9C%E7%B4%A2%20%E3%82%AD%E3%83%BC=%E7%9B%B8%E8%AB%87%2F%E7%A2%BA%E8%AA%8D&page=0",
    },
  ] satisfies Array<{
    input: Readonly<Record<string, string | number | null | undefined>>;
    expected: string;
  }>;

  it.each(cases)("returns $expected for the supplied parameters", ({ input, expected }) => {
    expect(toListQueryString(input)).toBe(expected);
  });
});

describe("parseListQueryString", () => {
  const cases = [
    { input: "", expected: {} },
    { input: "?a=b&c=d", expected: { a: "b", c: "d" } },
    { input: "a=b&c=d", expected: { a: "b", c: "d" } },
    { input: "empty=&q=%E7%9B%B8%E8%AB%87", expected: { empty: "", q: "相談" } },
  ] satisfies Array<{ input: string; expected: Record<string, string> }>;

  it.each(cases)("returns the decoded pairs for $input", ({ input, expected }) => {
    expect(parseListQueryString(input)).toEqual(expected);
  });
});

describe("list query round-trip", () => {
  const cases = [
    { q: "相談", page: 0, status: "確認待ち" },
    { keyword: "手続き/入社", offset: 20 },
  ] satisfies Array<Readonly<Record<string, string | number>>>;

  it.each(cases)("preserves every non-empty pair", (input) => {
    expect(parseListQueryString(toListQueryString(input))).toEqual(Object.fromEntries(Object.entries(input).map(([key, value]) => [key, String(value)])));
  });
});
