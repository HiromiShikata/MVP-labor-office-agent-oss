import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { D1AuditEventRepository } from "./D1AuditEventRepository";

type SqliteDatabase = {
  exec(sql: string): void;
  prepare(sql: string): { all(...values: unknown[]): unknown[]; run(...values: unknown[]): unknown };
  close(): void;
};

describe("D1AuditEventRepository", () => {
  it("lists only a tenant in newest-first order with limit and offset", async () => {
    const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as { DatabaseSync: new (path: string) => SqliteDatabase };
    const database = new DatabaseSync(":memory:");
    database.exec(
      "CREATE TABLE audit_events(id TEXT PRIMARY KEY,tenant_id TEXT,actor_user_id TEXT,action TEXT,target_path TEXT,status INTEGER,occurred_at TEXT);",
    );
    const d1 = {
      prepare(sql: string) {
        let values: unknown[] = [];
        const statement = {
          bind(...next: unknown[]) {
            values = next;
            return statement;
          },
          async all<T>() {
            return { results: database.prepare(sql).all(...values) as T[] };
          },
          async run() {
            database.prepare(sql).run(...values);
            return {};
          },
        };
        return statement;
      },
    } as unknown as D1Database;
    const repository = new D1AuditEventRepository(d1);
    for (const event of [
      ["old", "tenant-a", "2026-12-27T00:00:00.000Z"],
      ["new", "tenant-a", "2026-12-27T01:00:00.000Z"],
      ["other", "tenant-b", "2026-12-27T02:00:00.000Z"],
    ])
      database
        .prepare("INSERT INTO audit_events(id,tenant_id,actor_user_id,action,target_path,status,occurred_at) VALUES (?,?,?,?,?,?,?)")
        .run(event[0], event[1], "user", "POST /api/roles", "/api/roles", 201, event[2]);
    await expect(repository.listByTenant("tenant-a", 1, 1)).resolves.toMatchObject([{ id: "old", tenantId: "tenant-a" }]);
    database.close();
  });
});
