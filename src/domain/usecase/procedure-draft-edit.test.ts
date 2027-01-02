import { describe, expect, it } from "vitest";
import type { DraftEdit, DraftRecord, ProcedureRecord, ProcedureRepository } from "./adapter-interface/repository/procedure-repository";
import { procedureDraftEdit } from "./procedure-draft-edit";

const validBody = {
  displayName: "テスト 太郎",
  address: "千葉県千葉市テスト町1-1",
  employmentType: "正社員",
  hiredOn: "2026-12-01",
  monthlyPayYen: 300000,
  applicableInsurance: "健康保険・厚生年金",
  prefecture: "千葉県",
  ageYears: 35,
};

const procedure = (status: string): ProcedureRecord => ({
  id: "procedure-1",
  clientId: "client-a",
  employeeId: "employee-1",
  kind: "social_insurance_acquisition",
  status,
  eventDate: "2026-12-01",
  createdAt: "2026-12-27T00:00:00.000Z",
});
const draft = (status: string): DraftRecord => ({
  id: "draft-1",
  procedureCaseId: "procedure-1",
  schemaVersion: "shaho-acquisition-v1",
  payloadJson: "{}",
  validationJson: '{"errors":[]}',
  status,
});

const fakeRepository = (options: { procedureStatus: string; draftStatus: string; editResult?: DraftRecord | null }) => {
  const edits: DraftEdit[] = [];
  const repository = {
    find: async () => procedure(options.procedureStatus),
    findDraft: async () => draft(options.draftStatus),
    editDraft: async (edit: DraftEdit) => {
      edits.push(edit);
      return options.editResult === undefined ? { ...draft(options.draftStatus), editedBy: edit.editedBy, editedAt: edit.editedAt } : options.editResult;
    },
  };
  return { repository: repository as unknown as ProcedureRepository, edits };
};

describe("procedureDraftEdit", () => {
  it.each([
    {
      name: "a body that is not an object",
      body: [],
      procedureStatus: "drafted",
      draftStatus: "drafted",
      expected: { ok: false, error: "invalid_request" },
    },
    {
      name: "a procedure already approved",
      body: validBody,
      procedureStatus: "submission_waiting",
      draftStatus: "approved",
      expected: { ok: false, error: "not_editable" },
    },
    {
      name: "a draft already approved while the procedure still reads drafted",
      body: validBody,
      procedureStatus: "drafted",
      draftStatus: "approved",
      expected: { ok: false, error: "not_editable" },
    },
    {
      name: "a missing required field",
      body: { ...validBody, displayName: "" },
      procedureStatus: "drafted",
      draftStatus: "drafted",
      expected: { ok: false, error: "missing_required_fields", missingFields: ["name"] },
    },
    {
      name: "a monthly pay that the premium table does not cover",
      body: { ...validBody, monthlyPayYen: 1 },
      procedureStatus: "drafted",
      draftStatus: "drafted",
      expected: { ok: false, error: "unsupported_monthly_remuneration" },
    },
    {
      name: "an employee prefecture that the premium table does not cover",
      body: { ...validBody, prefecture: "架空県" },
      procedureStatus: "drafted",
      draftStatus: "drafted",
      expected: { ok: false, error: "unsupported_prefecture", prefecture: "架空県" },
    },
    {
      name: "a hire date that is not a date",
      body: { ...validBody, hiredOn: "not-a-date" },
      procedureStatus: "drafted",
      draftStatus: "drafted",
      expected: { ok: false, error: "invalid_hired_on" },
    },
  ])("rejects $name without writing", async ({ body, procedureStatus, draftStatus, expected }) => {
    const { repository, edits } = fakeRepository({ procedureStatus, draftStatus });
    const result = await procedureDraftEdit(
      { procedureCaseId: "procedure-1", body, editedBy: "owner-a", editedAt: "2026-12-28T01:00:00.000Z" },
      { repository },
    );
    expect(result).toEqual(expected);
    expect(edits).toEqual([]);
  });

  it("stores the editor, the edit time, the derived deadline and the employee fields of a valid draft", async () => {
    const { repository, edits } = fakeRepository({ procedureStatus: "drafted", draftStatus: "drafted" });
    const result = await procedureDraftEdit(
      { procedureCaseId: "procedure-1", body: validBody, editedBy: "owner-a", editedAt: "2026-12-28T01:00:00.000Z" },
      { repository },
    );
    expect(result.ok).toBe(true);
    expect(edits).toEqual([
      {
        procedureCaseId: "procedure-1",
        employeeId: "employee-1",
        payload: JSON.stringify({
          displayName: "テスト 太郎",
          address: "千葉県千葉市テスト町1-1",
          employmentType: "正社員",
          hiredOn: "2026-12-01",
          monthlyPayYen: 300000,
          applicableInsurance: "健康保険・厚生年金",
          prefecture: "千葉県",
          ageYears: 35,
        }),
        deadlineOn: (result as { deadlineOn: string }).deadlineOn,
        leftOnUpdate: null,
        employee: {
          displayName: "テスト 太郎",
          hiredOn: "2026-12-01",
          employmentType: "正社員",
          monthlyPayYen: 300000,
          socialInsurance: 1,
          employmentInsurance: 0,
        },
        editedBy: "owner-a",
        editedAt: "2026-12-28T01:00:00.000Z",
      },
    ]);
  });

  it("reports not_editable when the repository refuses the edit because an approval won the race", async () => {
    const { repository, edits } = fakeRepository({ procedureStatus: "drafted", draftStatus: "drafted", editResult: null });
    const result = await procedureDraftEdit(
      { procedureCaseId: "procedure-1", body: validBody, editedBy: "owner-a", editedAt: "2026-12-28T01:00:00.000Z" },
      { repository },
    );
    expect(result).toEqual({ ok: false, error: "not_editable" });
    expect(edits).toHaveLength(1);
  });
});
