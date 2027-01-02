import { describe, expect, it, vi } from "vitest";
import type { ProcedureRepository } from "./adapter-interface/repository/procedure-repository";
import { procedureBulkApprove } from "./procedure-bulk-approve";

const timestamp = "2027-01-01T00:00:00.000Z";

function repository(status: string, validationErrors: string[] = []) {
  return {
    findStatus: vi.fn().mockResolvedValue({ status, clientId: "client-1", validationErrors }),
    approve: vi.fn().mockResolvedValue(undefined),
  } as unknown as ProcedureRepository;
}

describe("procedureBulkApprove", () => {
  it("records the signed-in approver and the approval time on each approved draft", async () => {
    const repo = repository("drafted");
    const result = await procedureBulkApprove(
      { procedureCaseIds: ["procedure-1"], clientId: "client-1", timestamp, approvedBy: "user-owner" },
      { repository: repo },
    );
    expect(result).toEqual({ outcome: "success", results: [{ procedureCaseId: "procedure-1", status: "submission_waiting" }] });
    expect(repo.approve).toHaveBeenCalledWith("procedure-1", timestamp, "user-owner");
  });

  it("approves a leave case the same way as an acquisition case", async () => {
    const repo = repository("drafted");
    await procedureBulkApprove({ procedureCaseIds: ["loss-1"], clientId: "client-1", timestamp, approvedBy: "user-owner" }, { repository: repo });
    expect(repo.approve).toHaveBeenCalledWith("loss-1", timestamp, "user-owner");
  });

  it.each([
    { name: "one missing field", validationErrors: ["leaveDate"] },
    { name: "several missing fields", validationErrors: ["leaveDate", "applicableInsurance"] },
  ])("refuses a drafted resignation with $name", async ({ validationErrors }) => {
    const repo = repository("drafted", validationErrors);
    const result = await procedureBulkApprove(
      { procedureCaseIds: ["loss-1"], clientId: "client-1", timestamp, approvedBy: "user-owner" },
      { repository: repo },
    );
    expect(result).toEqual({
      outcome: "success",
      results: [{ procedureCaseId: "loss-1", error: "missing_required_fields", missingFields: validationErrors }],
    });
    expect(repo.approve).not.toHaveBeenCalled();
  });
});
