import { describe, expect, it, vi } from "vitest";
import { procedureCreateFromEmployeeEvent } from "./procedure-create-from-employee-event";

describe("procedureCreateFromEmployeeEvent", () => {
  it.each([
    { noticeVersion: "v1", expected: "consent_required" },
    { noticeVersion: "v3", expected: "collecting_info" },
  ])("handles consent version $noticeVersion", async ({ noticeVersion, expected }) => {
    const result = await procedureCreateFromEmployeeEvent(
      { clientId: "client-1", kind: "join", employee: {} },
      {
        repository: { createEmployee: vi.fn(), createProcedure: vi.fn(), createEmployeeEvent: vi.fn(), createDeadline: vi.fn(), createDraft: vi.fn() } as never,
        consent: { findLatest: vi.fn().mockResolvedValue({ clientId: "client-1", noticeVersion, consentedBy: "client-1", consentedAt: "now" }), save: vi.fn() },
        createId: vi.fn().mockReturnValue("id"),
        timestamp: vi.fn().mockReturnValue("now"),
        noticeVersion: "v3",
      },
    );
    expect(result.outcome).toBe(expected);
  });
});
