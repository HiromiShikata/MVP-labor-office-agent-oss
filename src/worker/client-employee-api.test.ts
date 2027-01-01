import { describe, expect, it } from "vitest";
import app from "./index";

const officeAuthorization = `Basic ${btoa("office:secret")}`;
const clientAuthorization = `Basic ${btoa("client:client-secret")}`;

type ReadDatabaseRows = { clients?: Array<Record<string, unknown>>; employees?: Array<Record<string, unknown>> };

function emptyDatabase(rows: ReadDatabaseRows = {}): D1Database {
  return {
    prepare(sql: string) {
      let parameters: unknown[] = [];
      const statement = {
        bind(...values: unknown[]) {
          parameters = values;
          return statement;
        },
        async all() {
          if (sql.includes("FROM clients")) return { results: rows.clients ?? [] };
          if (sql.includes("FROM employees")) return { results: rows.employees ?? [] };
          return { results: [] };
        },
        async first() {
          if (sql.includes("FROM clients WHERE id")) return rows.clients?.find((row) => row.id === parameters[0]) ?? null;
          return null;
        },
      };
      return statement;
    },
  } as unknown as D1Database;
}

function request(path: string, authorization: string, environment: Record<string, unknown> = {}, rows: ReadDatabaseRows = {}) {
  return app.request(
    path,
    { headers: { authorization } },
    {
      DB: emptyDatabase(rows),
      AI: {
        async run() {
          return {};
        },
      },
      BASIC_AUTH_USERNAME: "office",
      BASIC_AUTH_PASSWORD: "secret",
      CLIENT_CREDENTIALS: JSON.stringify([{ username: "client", password: "client-secret", clientId: "client-1" }]),
      ...environment,
    },
  );
}

describe("client and employee read endpoints", () => {
  it("returns clients and the total count for the office principal", async () => {
    const response = await request(
      "/api/clients?q=food&limit=1&offset=0",
      officeAuthorization,
      {},
      {
        clients: [{ id: "client-1", name: "Alpha Foods", prefecture: "千葉県", municipality: "勝浦市", industry: "食品", employee_band: "1-10" }],
      },
    );
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      clients: [{ id: "client-1", name: "Alpha Foods", prefecture: "千葉県", municipality: "勝浦市", industry: "食品", employeeBand: "1-10" }],
      total: 1,
    });
  });

  it("rejects invalid pagination values with the typed error", async () => {
    for (const query of ["limit=0", "limit=101", "offset=-1", "limit=abc"]) {
      const response = await request(`/api/clients?${query}`, officeAuthorization);
      expect(response.status).toBe(400);
      await expect(response.json()).resolves.toEqual({ error: "invalid_pagination" });
    }
  });

  it("forbids a client principal from listing all clients", async () => {
    const response = await request("/api/clients", clientAuthorization);
    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({ error: "forbidden" });
  });

  it("rejects a client registration that carries no credentials", async () => {
    const response = await app.request(
      "/api/clients",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: "Alpha Foods", prefecture: "千葉県", municipality: "勝浦市", industry: "食品", employeeBand: "1-10" }),
      },
      { DB: emptyDatabase(), BASIC_AUTH_USERNAME: "office", BASIC_AUTH_PASSWORD: "secret" } as never,
    );
    expect(response.status).toBe(401);
  });

  it("returns, scopes, and reports not-found for client detail", async () => {
    const rows = {
      clients: [
        { id: "client-1", name: "Alpha Foods", prefecture: "千葉県", municipality: "勝浦市", industry: "食品", employee_band: "1-10" },
        { id: "client-2", name: "Beta Works", prefecture: "東京都", municipality: "港区", industry: "製造", employee_band: "11-50" },
      ],
    };
    const officeResponse = await request("/api/clients/client-1", officeAuthorization, {}, rows);
    expect(officeResponse.status).toBe(200);
    const missingResponse = await request("/api/clients/missing", officeAuthorization, {}, { clients: [] });
    expect(missingResponse.status).toBe(404);
    await expect(missingResponse.json()).resolves.toEqual({ error: "client_not_found" });
    expect((await request("/api/clients/client-1", clientAuthorization, {}, rows)).status).toBe(200);
    const forbiddenResponse = await request("/api/clients/client-2", clientAuthorization, {}, rows);
    expect(forbiddenResponse.status).toBe(403);
    await expect(forbiddenResponse.json()).resolves.toEqual({ error: "forbidden" });
  });

  it("requires clientId, applies pagination, and scopes employees to the principal", async () => {
    const missingClientId = await request("/api/employees", officeAuthorization);
    expect(missingClientId.status).toBe(400);
    await expect(missingClientId.json()).resolves.toEqual({ error: "client_id_required" });
    const invalidPagination = await request("/api/employees?clientId=client-1&offset=-1", officeAuthorization);
    expect(invalidPagination.status).toBe(400);
    await expect(invalidPagination.json()).resolves.toEqual({ error: "invalid_pagination" });
    const employees = [
      { id: "employee-1", client_id: "client-1", display_name: "Aiko Sato", hired_on: "2024-04-01", left_on: null, employment_type: "full_time" },
    ];
    const employeeResponse = await request("/api/employees?clientId=client-1&q=sato&limit=20&offset=0", clientAuthorization, {}, { employees });
    expect(employeeResponse.status).toBe(200);
    await expect(employeeResponse.json()).resolves.toEqual({
      employees: [{ id: "employee-1", clientId: "client-1", displayName: "Aiko Sato", hiredOn: "2024-04-01", leftOn: null, employmentType: "full_time" }],
      total: 1,
    });
    const forbidden = await request("/api/employees?clientId=client-2", clientAuthorization, {}, { employees });
    expect(forbidden.status).toBe(403);
    await expect(forbidden.json()).resolves.toEqual({ error: "forbidden" });
  });
});
