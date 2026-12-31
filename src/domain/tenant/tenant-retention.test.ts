import { describe, expect, it } from "vitest";
import { TENANT_RETENTION_DAYS, tenantRetentionStatus } from "./tenant-retention";

describe("tenantRetentionStatus", () => {
  it("uses the ninety-day UTC retention boundary", () => {
    expect(TENANT_RETENTION_DAYS).toBe(90);
    const contractEndedAt = "2026-01-01T00:00:00.000Z";
    const cases = [
      { now: "2025-12-31T23:59:59.999Z", expected: "export-available" },
      { now: "2026-04-01T00:00:00.000Z", expected: "deletion-due" },
      { now: "2026-03-31T23:59:59.999Z", expected: "export-available" },
    ] as const;
    for (const testCase of cases) expect(tenantRetentionStatus({ contractEndedAt, now: testCase.now })).toBe(testCase.expected);
  });

  it("keeps a tenant with no contract end active", () => {
    expect(tenantRetentionStatus({ contractEndedAt: null, now: "2026-12-27T00:00:00.000Z" })).toBe("contract-active");
  });
});
