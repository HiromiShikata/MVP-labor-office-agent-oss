import { describe, expect, it } from "vitest";
import { calculateSocialInsuranceLossDate, calculateSocialInsuranceLossDeadline } from "./social-insurance-loss-deadline";

describe("calculateSocialInsuranceLossDate", () => {
  it.each([
    { leaveDate: "2026-09-30", expected: "2026-10-01" },
    { leaveDate: "2026-12-31", expected: "2027-01-01" },
    { leaveDate: "2028-02-28", expected: "2028-02-29" },
  ])("sets the loss date to the day after the resignation date $leaveDate", ({ leaveDate, expected }) => {
    expect(calculateSocialInsuranceLossDate(leaveDate)).toBe(expected);
  });
});

describe("calculateSocialInsuranceLossDeadline", () => {
  it.each([
    { leaveDate: "2026-09-30", expected: "2026-10-06" },
    { leaveDate: "2026-12-31", expected: "2027-01-06" },
    { leaveDate: "2028-02-28", expected: "2028-03-05" },
  ])("sets the deadline five days after the loss date of resignation $leaveDate", ({ leaveDate, expected }) => {
    expect(calculateSocialInsuranceLossDeadline(leaveDate)).toBe(expected);
  });

  it("rejects a value that is not a calendar date", () => {
    expect(() => calculateSocialInsuranceLossDeadline("2026-02-30")).toThrow();
  });
});
