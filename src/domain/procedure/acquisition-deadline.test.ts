import { describe, expect, it } from "vitest";
import { calculateSocialInsuranceAcquisitionDeadline } from "./acquisition-deadline";

describe("calculateSocialInsuranceAcquisitionDeadline", () => {
  const cases = [
    { name: "adds five days within a month", hiredOn: "2027-01-13", expected: "2027-01-18" },
    { name: "adds five days across a month boundary", hiredOn: "2027-01-31", expected: "2027-02-05" },
    { name: "rejects an impossible calendar date", hiredOn: "2027-02-30", expectedError: true },
  ];

  it.each(cases)("$name", ({ hiredOn, expected, expectedError }) => {
    if (expectedError) {
      expect(() => calculateSocialInsuranceAcquisitionDeadline(hiredOn)).toThrow(Error);
    } else {
      expect(calculateSocialInsuranceAcquisitionDeadline(hiredOn)).toBe(expected);
    }
  });
});
