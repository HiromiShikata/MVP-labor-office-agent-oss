import { describe, expect, it } from "vitest";
import app from "./index";

type CriterionRows = {
  agentRuns?: Array<Record<string, unknown>>;
  answers?: Array<Record<string, unknown>>;
  clients?: Array<Record<string, unknown>>;
  consultations?: Array<Record<string, unknown>>;
  procedures?: Array<Record<string, unknown>>;
};

function criterionDatabase(rows: CriterionRows, writes: string[]): D1Database {
  return {
    prepare(sql: string) {
      if (/\b(?:INSERT|UPDATE|DELETE)\b/i.test(sql)) writes.push(sql);
      let parameters: unknown[] = [];
      const statement = {
        bind(...values: unknown[]) {
          parameters = values;
          return statement;
        },
        async all() {
          if (sql.includes("consultations")) return { results: rows.consultations ?? [] };
          if (sql.includes("answers")) return { results: rows.answers?.filter((row) => row.consultation_id === parameters[0]) ?? [] };
          if (sql.includes("procedures")) return { results: rows.procedures ?? [] };
          if (sql.includes("agent_runs")) {
            const agentRuns = rows.agentRuns ?? [];
            if (sql.includes("ORDER BY created_at DESC")) {
              return {
                results: agentRuns.slice().sort((left, right) => String(right.created_at).localeCompare(String(left.created_at))),
              };
            }
            return { results: agentRuns };
          }
          if (sql.includes("clients")) {
            if (sql.includes("ORDER BY name")) {
              const [limit, offset] = parameters.slice(-2).map(Number);
              return {
                results: (rows.clients ?? [])
                  .slice()
                  .sort((left, right) => String(left.name).localeCompare(String(right.name)))
                  .slice(offset, offset + limit),
              };
            }
            return { results: rows.clients ?? [] };
          }
          return { results: [] };
        },
        async first() {
          const id = parameters[0];
          if (sql.includes("consultations")) return rows.consultations?.find((row) => row.id === id) ?? null;
          if (sql.includes("answers")) return rows.answers?.find((row) => row.consultation_id === id) ?? null;
          if (sql.includes("procedures")) return rows.procedures?.find((row) => row.id === id) ?? null;
          if (sql.includes("agent_runs")) return rows.agentRuns?.find((row) => row.id === id) ?? null;
          if (sql.includes("clients")) return rows.clients?.find((row) => row.id === id) ?? null;
          return null;
        },
        async run() {
          return { success: true, meta: {} };
        },
      };
      return statement;
    },
  } as unknown as D1Database;
}

function request(path: string, body: object, writes: string[]) {
  return app.request(
    path,
    { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) },
    {
      DB: criterionDatabase({ procedures: [{ id: "procedure-1" }] }, writes),
      AI: {
        async run() {
          return {};
        },
      },
      BASIC_AUTH_USERNAME: "office",
      BASIC_AUTH_PASSWORD: "secret",
      CLIENT_CREDENTIALS: JSON.stringify([{ username: "client", password: "client-secret", clientId: "client-1" }]),
    },
  );
}

describe("unauthenticated writes", () => {
  it.each([
    { path: "/api/clients", body: { name: "Registered Client", prefecture: "東京都", municipality: "港区", industry: "IT", employeeBand: "1-10" } },
    { path: "/api/procedures/procedure-1/answer", body: { answers: { employmentType: "full_time" } } },
  ])("rejects POST $path without writing", async ({ path, body }) => {
    const writes: string[] = [];
    const response = await request(path, body, writes);
    expect(response.status).toBe(401);
    expect(writes).toEqual([]);
  });
});
