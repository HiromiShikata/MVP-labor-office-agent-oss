import { describe, expect, it } from "vitest";
import { consultationEvidenceQuery } from "./consultation-evidence-query";

describe("consultationEvidenceQuery", () => {
  it.each([
    { subject: "a", body: "b", expected: "a b" },
    { subject: "q", body: "q", expected: "q q" },
  ])("joins $subject and $body", ({ subject, body, expected }) => {
    expect(consultationEvidenceQuery({ subject, body })).toBe(expected);
  });
});
