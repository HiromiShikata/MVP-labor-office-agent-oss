import { describe, expect, it } from "vitest";
import { D1ClientOptionRepository } from "./D1ClientOptionRepository";

describe("D1ClientOptionRepository", () => {
  it.each([
    { method: "listByTenant" as const, sql: "SELECT id,name FROM clients WHERE tenant_id=? ORDER BY name", values: ["tenant"] },
    {
      method: "listAssigned" as const,
      sql: "SELECT c.id,c.name FROM clients c JOIN user_clients u ON u.client_id=c.id WHERE c.tenant_id=? AND u.user_id=? ORDER BY c.name",
      values: ["tenant", "user"],
    },
  ])("returns rows from $method with tenant restriction", async ({ method, sql, values }) => {
    const calls: { sql: string; values: unknown[] }[] = [];
    const rows = [{ id: "client", name: "Client" }];
    const db = {
      prepare(statement: string) {
        return {
          bind(...bound: unknown[]) {
            calls.push({ sql: statement, values: bound });
            return {
              async all() {
                return { results: rows };
              },
            };
          },
        };
      },
    } as unknown as D1Database;
    const repository = new D1ClientOptionRepository(db);
    const result = method === "listByTenant" ? await repository.listByTenant("tenant") : await repository.listAssigned("tenant", "user");
    expect(result).toEqual(rows);
    expect(calls).toEqual([{ sql, values }]);
  });
});
