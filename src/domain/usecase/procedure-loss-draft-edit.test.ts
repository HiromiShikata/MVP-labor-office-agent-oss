import { describe, expect, it, vi } from "vitest";
import type { ProcedureRepository } from "./adapter-interface/repository/procedure-repository";
import { procedureDraftEdit } from "./procedure-draft-edit";

const lossProcedure = {
  id: "procedure-1",
  clientId: "client-a",
  employeeId: "employee-1",
  kind: "social_insurance_loss",
  status: "drafted",
  eventDate: "2026-12-31",
  createdAt: "2026-12-27T00:00:00.000Z",
};

function repository() {
  return {
    find: vi.fn().mockResolvedValue(lossProcedure),
    findDraft: vi.fn().mockResolvedValue({
      id: "draft-1",
      procedureCaseId: "procedure-1",
      schemaVersion: "shaho-loss-v1",
      payloadJson: "{}",
      validationJson: '{"errors":[]}',
      status: "drafted",
    }),
    findEmployee: vi.fn().mockResolvedValue({
      id: "employee-1",
      clientId: "client-a",
      displayName: "山田太郎",
      hiredOn: "2027-01-13",
      leftOn: "2026-12-31",
      employmentType: "正社員",
      monthlyPayYen: 320000,
      socialInsurance: 1,
      employmentInsurance: 1,
    }),
    editDraft: vi.fn().mockImplementation(async (edit: { payload: string; editedBy: string; editedAt: string }) => ({
      id: "draft-1",
      procedureCaseId: "procedure-1",
      schemaVersion: "shaho-loss-v1",
      payloadJson: edit.payload,
      validationJson: '{"errors":[]}',
      status: "drafted",
      editedBy: edit.editedBy,
      editedAt: edit.editedAt,
    })),
  };
}

const editInput = (body: unknown) => ({ procedureCaseId: "procedure-1", body, editedBy: "user-1", editedAt: "2027-01-01T00:00:00.000Z" });

describe("procedureDraftEdit for a resignation (social_insurance_loss)", () => {
  it.each([
    { leaveDate: "2026-09-30", lossDate: "2026-10-01", deadlineOn: "2026-10-06" },
    { leaveDate: "2026-12-31", lossDate: "2027-01-01", deadlineOn: "2027-01-06" },
  ])("keeps the resignation date and calculates the deadline from it for $leaveDate", async ({ leaveDate, lossDate, deadlineOn }) => {
    const repo = repository();
    const result = await procedureDraftEdit(editInput({ displayName: "山田太郎", applicableInsurance: "健康保険・厚生年金保険", leaveDate }), {
      repository: repo as unknown as ProcedureRepository,
    });
    expect(result).toMatchObject({ ok: true, deadlineOn });
    const edit = vi.mocked(repo.editDraft).mock.calls[0][0];
    expect(edit.deadlineOn).toBe(deadlineOn);
    expect(JSON.parse(edit.payload)).toEqual({ displayName: "山田太郎", applicableInsurance: "健康保険・厚生年金保険", leaveDate, lossDate });
  });

  it("saves the resignation date to the employee record in the same edit as the draft and deadline", async () => {
    const repo = repository();
    await procedureDraftEdit(editInput({ displayName: "山田太郎", applicableInsurance: "健康保険", leaveDate: "2026-12-31" }), {
      repository: repo as unknown as ProcedureRepository,
    });
    const edit = vi.mocked(repo.editDraft).mock.calls[0][0];
    expect(edit.leftOnUpdate).toBe("2026-12-31");
    expect(edit.deadlineOn).toBe("2027-01-06");
  });

  it("does not recalculate the deadline from the hire date or overwrite the stored hire date", async () => {
    const repo = repository();
    await procedureDraftEdit(editInput({ displayName: "山田太郎", applicableInsurance: "健康保険", leaveDate: "2026-09-30" }), {
      repository: repo as unknown as ProcedureRepository,
    });
    const edit = vi.mocked(repo.editDraft).mock.calls[0][0];
    expect(edit.employee.hiredOn).toBe("2027-01-13");
    expect(edit.deadlineOn).toBe("2026-10-06");
  });

  it("requires the resignation date", async () => {
    const repo = repository();
    const result = await procedureDraftEdit(editInput({ displayName: "山田太郎", applicableInsurance: "健康保険" }), {
      repository: repo as unknown as ProcedureRepository,
    });
    expect(result).toEqual({ ok: false, error: "missing_required_fields", missingFields: ["leaveDate"] });
    expect(repo.editDraft).not.toHaveBeenCalled();
  });

  it("rejects a resignation date that is not a calendar date", async () => {
    const repo = repository();
    const result = await procedureDraftEdit(editInput({ displayName: "山田太郎", applicableInsurance: "健康保険", leaveDate: "2026-02-30" }), {
      repository: repo as unknown as ProcedureRepository,
    });
    expect(result).toEqual({ ok: false, error: "invalid_leave_date" });
    expect(repo.editDraft).not.toHaveBeenCalled();
  });
});
