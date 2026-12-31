import { describe, expect, it } from "vitest";
import app from "./index";

const authorization = `Basic ${btoa("office:secret")}`;

function request(path: string) {
  const statements: Array<{ sql: string; values: unknown[] }> = [];
  const db = {
    prepare(sql: string) {
      const statement = {
        values: [] as unknown[],
        bind(...values: unknown[]) {
          this.values = values;
          statements.push({ sql, values });
          return this;
        },
        async all() {
          return {
            results: [
              {
                id: "procedure-1",
                client_id: "client-1",
                client_name: "Alpha Foods",
                employee_id: "employee-1",
                employee_name: "山田太郎",
                kind: "social_insurance_acquisition",
                status: "drafted",
                due_on: "2026-12-28",
                event_date: "2026-12-01",
                created_at: "2026-12-01T00:00:00Z",
              },
            ],
          };
        },
        async first() {
          return { count: 1 };
        },
      };
      return statement;
    },
  } as unknown as D1Database;
  return app
    .request(path, { headers: { authorization } }, { DB: db, BASIC_AUTH_USERNAME: "office", BASIC_AUTH_PASSWORD: "secret" })
    .then(async (response) => ({ response, body: await response.json(), statements }));
}

describe("procedure list API approved contract", () => {
  it("returns client and deadline data and applies kind, status, and due filters", async () => {
    const { response, body, statements } = await request("/api/procedures?kind=social_insurance_acquisition&status=drafted&dueWithin=7&limit=50&offset=0");
    expect(response.status).toBe(200);
    expect(body).toMatchObject({ procedures: [{ clientName: "Alpha Foods", dueOn: "2026-12-28" }] });
    expect(statements.some(({ sql }) => sql.includes("dueWithin"))).toBe(false);
    expect(statements.flatMap(({ values }) => values)).toEqual(expect.arrayContaining(["social_insurance_acquisition", "drafted"]));
  });
});
