import { describe, expect, it } from "vitest";
import { D1ProcedureRepository } from "../adapter/d1/D1ProcedureRepository";
import { deserializeFixture, matrixFixtureImage, request } from "./role-permission-matrix.helpers";

const cookieFor = (principal: string) => `__Host-session=matrix-${principal}`;
const draftBody = {
  displayName: "テスト 太郎",
  address: "千葉県千葉市テスト町1-1",
  employmentType: "正社員",
  hiredOn: "2026-12-01",
  monthlyPayYen: 320000,
  applicableInsurance: "健康保険・厚生年金",
  prefecture: "千葉県",
  ageYears: 35,
};
const evidenceBody = {
  clientId: "client-a",
  title: "テスト根拠資料",
  body: "テスト用の根拠資料の本文",
  sourceUrl: "https://example.com/evidence",
  sourceVersion: "2026-12-01",
};
type Database = ReturnType<typeof deserializeFixture>["database"];
const evidenceCount = (database: Database) => (database.prepare("SELECT COUNT(*) AS count FROM tenant_evidence_materials").get() as { count: number }).count;

describe("POST /api/evidence-materials", () => {
  it.each([
    { principal: "evidence-register T", clientId: null, expected: 201, tenantId: "tenant-a" },
    { principal: "evidence-register V", clientId: null, expected: 403 },
    { principal: "evidence-register V", clientId: "client-a", expected: 201, tenantId: "tenant-a" },
    { principal: "evidence-register V", clientId: "client-hidden", expected: 403 },
    { principal: "evidence-register T", clientId: "client-hidden", expected: 201, tenantId: "tenant-a" },
    { principal: "Owner A", clientId: null, expected: 201, tenantId: "tenant-a" },
    { principal: "Owner B", clientId: null, expected: 201, tenantId: "tenant-b" },
    { principal: "Owner B", clientId: "client-a", expected: 403 },
    { principal: "No role", clientId: null, expected: 403 },
    { principal: "SuperAdmin", clientId: null, expected: 403 },
  ])("answers $expected for $principal with clientId $clientId", async ({ principal, clientId, expected, tenantId }) => {
    const { database, db } = deserializeFixture(matrixFixtureImage);
    const before = evidenceCount(database);
    const response = await request(db, cookieFor(principal), "/api/evidence-materials", "POST", { ...evidenceBody, clientId });
    expect(response.status).toBe(expected);
    if (expected !== 201) {
      expect(evidenceCount(database)).toBe(before);
      return;
    }
    const body = (await response.json()) as { evidenceMaterial: { id: string; clientId: string | null; sourceUrl: string; registeredBy: string } };
    expect(body.evidenceMaterial).toMatchObject({ clientId, sourceUrl: "https://example.com/evidence", registeredBy: expect.any(String) });
    const row = database.prepare("SELECT tenant_id, client_id FROM tenant_evidence_materials WHERE id = ?").get(body.evidenceMaterial.id) as {
      tenant_id: string;
      client_id: string | null;
    };
    expect(row).toEqual({ tenant_id: tenantId, client_id: clientId });
    expect(evidenceCount(database)).toBe(before + 1);
  });

  it("rejects a source that is not https with 400 and writes nothing", async () => {
    const { database, db } = deserializeFixture(matrixFixtureImage);
    const before = evidenceCount(database);
    const response = await request(db, cookieFor("Owner A"), "/api/evidence-materials", "POST", {
      ...evidenceBody,
      sourceUrl: "http://example.com/evidence",
    });
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "invalid_request" });
    expect(evidenceCount(database)).toBe(before);
  });
});

describe("PUT /api/procedures/:id/draft", () => {
  it("records who edited the draft and when, updates the derived records and audits the change", async () => {
    const { database, db } = deserializeFixture(matrixFixtureImage);
    const response = await request(db, cookieFor("Owner A"), "/api/procedures/procedure-tenant-a/draft", "PUT", draftBody);
    expect(response.status).toBe(200);
    const body = (await response.json()) as { draft: { status: string; editedBy: string; editedAt: string }; deadlineOn: string };
    expect(body.draft).toMatchObject({ status: "drafted", editedBy: "owner-a" });
    const stored = database
      .prepare("SELECT edited_by, edited_at, payload_json FROM application_drafts WHERE procedure_case_id = ?")
      .get("procedure-tenant-a") as { edited_by: string; edited_at: string; payload_json: string };
    expect(stored.edited_by).toBe("owner-a");
    expect(stored.edited_at).toBe(body.draft.editedAt);
    expect(JSON.parse(stored.payload_json)).toMatchObject({ monthlyPayYen: 320000, address: "千葉県千葉市テスト町1-1" });
    expect(database.prepare("SELECT display_name, monthly_pay_yen FROM employees WHERE id = ?").get("employee-tenant-a")).toEqual({
      display_name: "テスト 太郎",
      monthly_pay_yen: 320000,
    });
    expect(database.prepare("SELECT due_on FROM deadlines WHERE procedure_case_id = ?").get("procedure-tenant-a")).toEqual({ due_on: body.deadlineOn });
    expect(database.prepare("SELECT actor_user_id, action, status FROM audit_events WHERE action = ?").all("PUT /api/procedures/:id/draft")).toEqual([
      { actor_user_id: "owner-a", action: "PUT /api/procedures/:id/draft", status: 200 },
    ]);
  });

  it("answers 409 and leaves the draft unchanged once the procedure is approved", async () => {
    const { database, db } = deserializeFixture(matrixFixtureImage);
    const approve = await request(db, cookieFor("procedure-approve T"), "/api/procedures/bulk-approve?clientId=client-a", "POST", {
      procedureCaseIds: ["procedure-tenant-a"],
    });
    expect(approve.status).toBe(200);
    const before = database.prepare("SELECT * FROM application_drafts WHERE procedure_case_id = ?").get("procedure-tenant-a");
    const response = await request(db, cookieFor("Owner A"), "/api/procedures/procedure-tenant-a/draft", "PUT", draftBody);
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: "not_editable" });
    expect(database.prepare("SELECT * FROM application_drafts WHERE procedure_case_id = ?").get("procedure-tenant-a")).toEqual(before);
  });

  it("answers 400 with the missing field names for an incomplete draft", async () => {
    const { db } = deserializeFixture(matrixFixtureImage);
    const response = await request(db, cookieFor("Owner A"), "/api/procedures/procedure-tenant-a/draft", "PUT", { ...draftBody, address: "" });
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "missing_required_fields", missingFields: ["address"] });
  });

  it("answers 400 when the pay is outside the premium table and writes nothing", async () => {
    const { database, db } = deserializeFixture(matrixFixtureImage);
    const before = database.prepare("SELECT * FROM application_drafts WHERE procedure_case_id = ?").get("procedure-tenant-a");
    const response = await request(db, cookieFor("Owner A"), "/api/procedures/procedure-tenant-a/draft", "PUT", { ...draftBody, monthlyPayYen: 1 });
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "unsupported_monthly_remuneration" });
    expect(database.prepare("SELECT * FROM application_drafts WHERE procedure_case_id = ?").get("procedure-tenant-a")).toEqual(before);
  });

  it("answers 400 for a body that is not an object and 404 for a procedure that does not exist", async () => {
    const { db } = deserializeFixture(matrixFixtureImage);
    const notObject = await request(db, cookieFor("Owner A"), "/api/procedures/procedure-tenant-a/draft", "PUT", ["not", "an", "object"]);
    expect(notObject.status).toBe(400);
    expect(await notObject.json()).toEqual({ error: "invalid_request" });
    const missing = await request(db, cookieFor("Owner A"), "/api/procedures/procedure-missing/draft", "PUT", draftBody);
    expect(missing.status).toBe(404);
  });

  it("answers 403 for a procedure the actor cannot view, even when the draft is complete", async () => {
    const { database, db } = deserializeFixture(matrixFixtureImage);
    const before = database.prepare("SELECT * FROM application_drafts WHERE procedure_case_id = ?").all("procedure-tenant-a");
    const response = await request(db, cookieFor("procedure-draft-edit V"), "/api/procedures/procedure-hidden/draft", "PUT", draftBody);
    expect(response.status).toBe(403);
    expect(database.prepare("SELECT * FROM application_drafts WHERE procedure_case_id = ?").all("procedure-tenant-a")).toEqual(before);
  });
});

describe("procedure draft edit racing an approval at the repository", () => {
  it("refuses an edit that arrives after the approval and keeps the approved draft", async () => {
    const { database, db } = deserializeFixture(matrixFixtureImage);
    const repository = new D1ProcedureRepository(db as unknown as D1Database);
    await repository.approve("procedure-tenant-a", "2026-12-28T00:00:00.000Z", "office");
    const approved = database.prepare("SELECT * FROM application_drafts WHERE procedure_case_id = ?").get("procedure-tenant-a");
    const result = await repository.editDraft({
      procedureCaseId: "procedure-tenant-a",
      employeeId: "employee-tenant-a",
      payload: "{}",
      deadlineOn: "2027-02-01",
      leftOnUpdate: null,
      employee: { displayName: "変更", hiredOn: "2026-12-01", employmentType: "正社員", monthlyPayYen: 1, socialInsurance: 1, employmentInsurance: 1 },
      editedBy: "owner-a",
      editedAt: "2026-12-28T01:00:00.000Z",
    });
    expect(result).toBeNull();
    expect(database.prepare("SELECT * FROM application_drafts WHERE procedure_case_id = ?").get("procedure-tenant-a")).toEqual(approved);
    expect(database.prepare("SELECT due_on FROM deadlines WHERE procedure_case_id = ?").get("procedure-tenant-a")).toEqual({ due_on: "2027-01-15" });
  });

  it("applies an edit that lands before the approval and reports who edited it", async () => {
    const { database, db } = deserializeFixture(matrixFixtureImage);
    const repository = new D1ProcedureRepository(db as unknown as D1Database);
    const result = await repository.editDraft({
      procedureCaseId: "procedure-tenant-a",
      employeeId: "employee-tenant-a",
      payload: JSON.stringify({ displayName: "変更" }),
      deadlineOn: "2027-02-01",
      leftOnUpdate: null,
      employee: { displayName: "変更", hiredOn: "2026-12-01", employmentType: "正社員", monthlyPayYen: 300000, socialInsurance: 1, employmentInsurance: 0 },
      editedBy: "owner-a",
      editedAt: "2026-12-28T01:00:00.000Z",
    });
    expect(result).toMatchObject({ status: "drafted", editedBy: "owner-a", editedAt: "2026-12-28T01:00:00.000Z" });
    expect(database.prepare("SELECT due_on FROM deadlines WHERE procedure_case_id = ?").get("procedure-tenant-a")).toEqual({ due_on: "2027-02-01" });
    expect(database.prepare("SELECT display_name, employment_insurance FROM employees WHERE id = ?").get("employee-tenant-a")).toEqual({
      display_name: "変更",
      employment_insurance: 0,
    });
  });
});

describe("GET /api/ai-usage-records", () => {
  it("returns only the viewable client's records to a viewable-organizations holder", async () => {
    const { db } = deserializeFixture(matrixFixtureImage);
    const response = await request(db, cookieFor("ai-usage-record-view V"), "/api/ai-usage-records", "GET");
    expect(response.status).toBe(200);
    expect(((await response.json()) as { aiUsageRecords: Array<{ id: string }> }).aiUsageRecords.map((item) => item.id)).toEqual(["agent-run-tenant-a"]);
  });

  it("pages every tenant record with limit and offset", async () => {
    const { db } = deserializeFixture(matrixFixtureImage);
    const ids = async (query: string) =>
      (
        (
          (await (await request(db, cookieFor("ai-usage-record-view T"), `/api/ai-usage-records?${query}`, "GET")).json()) as {
            aiUsageRecords: Array<{ id: string }>;
          }
        ).aiUsageRecords ?? []
      ).map((item) => item.id);
    expect(await ids("limit=1&offset=0")).toEqual(["agent-run-hidden"]);
    expect(await ids("limit=1&offset=1")).toEqual(["agent-run-tenant-a"]);
    expect(await ids("limit=100&offset=2")).toEqual([]);
  });

  it("answers 400 for an out-of-range limit", async () => {
    const { db } = deserializeFixture(matrixFixtureImage);
    const response = await request(db, cookieFor("ai-usage-record-view T"), "/api/ai-usage-records?limit=0", "GET");
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "invalid_pagination" });
  });

  it("answers 403 to a holder of another operation and to SuperAdmin", async () => {
    const { db } = deserializeFixture(matrixFixtureImage);
    expect((await request(db, cookieFor("consultation-view T"), "/api/ai-usage-records", "GET")).status).toBe(403);
    expect((await request(db, cookieFor("SuperAdmin"), "/api/ai-usage-records", "GET")).status).toBe(403);
  });
});
