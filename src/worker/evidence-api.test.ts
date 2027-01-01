import { describe, expect, it } from "vitest";
import app from "./index";

const officeAuthorization = `Basic ${btoa("office:secret")}`;
const clientAuthorization = `Basic ${btoa("client:secret")}`;

function database(): D1Database {
  const rows = [
    {
      id: "evidence-1",
      kind: "law",
      title: "Alpha law",
      locator: "Article 1",
      source_url: "https://example.test/1",
      source_version: "v1",
      effective_from: "2026-01-01",
      body: "Body one leave",
    },
    {
      id: "evidence-2",
      kind: "law",
      title: "Beta law",
      locator: "Article 2",
      source_url: "https://example.test/2",
      source_version: "v2",
      effective_from: "2026-02-01",
      body: "Body two leave",
    },
  ];
  return {
    prepare(sql: string) {
      let parameters: unknown[] = [];
      const statement = {
        bind(...values: unknown[]) {
          parameters = values;
          return statement;
        },
        async all<T>() {
          return { results: (sql.includes("COUNT") ? [{ total: rows.length }] : rows) as T[] };
        },
        async first<T>() {
          return (rows.find((row) => row.id === parameters[0]) ?? null) as T | null;
        },
      };
      return statement;
    },
  } as unknown as D1Database;
}

function request(path: string, authorization = officeAuthorization) {
  return app.request(
    path,
    { headers: { authorization } },
    {
      DB: database(),
      BASIC_AUTH_USERNAME: "office",
      BASIC_AUTH_PASSWORD: "secret",
      CLIENT_CREDENTIALS: JSON.stringify([{ username: "client", password: "secret", clientId: "client-1" }]),
    },
  );
}

describe("evidence API", () => {
  it("lists camel-cased evidence summaries with total, search, kind, pagination, and stable ordering", async () => {
    const response = await request("/api/evidence?q=leave&kind=law&limit=1&offset=0");
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      evidence: [
        expect.objectContaining({
          id: "evidence-1",
          kind: "law",
          title: "Alpha law",
          sourceUrl: "https://example.test/1",
          sourceVersion: "v1",
          effectiveOn: "2026-01-01",
        }),
      ],
      total: 2,
    });
  });

  it.each([
    ["/api/evidence?kind=unknown", { error: "invalid_kind" }],
    ["/api/evidence?limit=0", { error: "invalid_pagination" }],
    ["/api/evidence?offset=-1", { error: "invalid_pagination" }],
  ])("rejects invalid list parameter %s", async (path, body) => {
    const response = await request(path);
    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual(body);
  });

  it("returns a detail body and reports an unknown id", async () => {
    const found = await request("/api/evidence/evidence-1");
    expect(found.status).toBe(200);
    await expect(found.json()).resolves.toEqual({ evidence: expect.objectContaining({ id: "evidence-1", body: "Body one leave" }) });
    const missing = await request("/api/evidence/unknown");
    expect(missing.status).toBe(404);
    await expect(missing.json()).resolves.toEqual({ error: "evidence_not_found" });
  });

  it.each(["/api/evidence", "/api/evidence/evidence-1"])("forbids client principals from %s", async (path) => {
    const response = await request(path, clientAuthorization);
    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({ error: "forbidden" });
  });
});
