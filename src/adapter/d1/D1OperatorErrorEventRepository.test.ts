import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { D1OperatorErrorEventRepository } from "./D1OperatorErrorEventRepository";

const createD1Double = () => {
  const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as {
    DatabaseSync: new (
      path: string,
    ) => { exec(sql: string): void; prepare(sql: string): { all(...values: unknown[]): unknown[]; run(...values: unknown[]): { changes: number } } };
  };
  const database = new DatabaseSync(":memory:");
  database.exec(
    "CREATE TABLE operator_http_error_events(id TEXT PRIMARY KEY,occurred_at TEXT NOT NULL,route_kind TEXT NOT NULL,error_kind TEXT NOT NULL,sent_at TEXT NULL,claim_id TEXT NULL);",
  );
  database
    .prepare("INSERT INTO operator_http_error_events(id,occurred_at,route_kind,error_kind,sent_at,claim_id) VALUES (?,?,?,?,?,?),(?,?,?,?,?,?)")
    .run(
      "event-1",
      "2026-12-28T01:00:00.000Z",
      "/api/health",
      "Error",
      null,
      null,
      "event-2",
      "2026-12-28T02:00:00.000Z",
      "/api/login",
      "TypeError",
      null,
      null,
    );
  const db = {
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
          const result = database.prepare(sql).run(...values);
          return { success: true, meta: { changes: result.changes } };
        },
      };
      return statement;
    },
  };
  const rows = () =>
    database.prepare("SELECT id,sent_at,claim_id FROM operator_http_error_events ORDER BY id").all() as Array<{
      id: string;
      sent_at: string | null;
      claim_id: string | null;
    }>;
  return { db: db as unknown as D1Database, rows };
};

describe("D1OperatorErrorEventRepository", () => {
  it("claims every unsent event in one conditional update and claims nothing again", async () => {
    const { db } = createD1Double();
    const repository = new D1OperatorErrorEventRepository(db);
    await expect(repository.claimUnsent("claim-a")).resolves.toBe(2);
    await expect(repository.claimUnsent("claim-b")).resolves.toBe(0);
  });

  it("lists only the events claimed under the given id, mapped to domain events", async () => {
    const { db } = createD1Double();
    const repository = new D1OperatorErrorEventRepository(db);
    await repository.claimUnsent("claim-a");
    await expect(repository.listClaimed("claim-a")).resolves.toEqual([
      { id: "event-1", event: { occurredAt: "2026-12-28T01:00:00.000Z", routeKind: "/api/health", errorKind: "Error" } },
      { id: "event-2", event: { occurredAt: "2026-12-28T02:00:00.000Z", routeKind: "/api/login", errorKind: "TypeError" } },
    ]);
    await expect(repository.listClaimed("claim-b")).resolves.toEqual([]);
  });

  it("marks sent only the events held by the claim and releases the claim of unsent events", async () => {
    const { db, rows } = createD1Double();
    const repository = new D1OperatorErrorEventRepository(db);
    await repository.claimUnsent("claim-a");
    await repository.releaseClaim("claim-a");
    expect(rows()).toEqual([
      { id: "event-1", sent_at: null, claim_id: null },
      { id: "event-2", sent_at: null, claim_id: null },
    ]);
    await repository.claimUnsent("claim-b");
    await repository.markSent("claim-a", "2026-12-28T05:00:00.000Z");
    expect(rows().every((row) => row.sent_at === null)).toBe(true);
    await repository.markSent("claim-b", "2026-12-28T05:00:00.000Z");
    expect(rows()).toEqual([
      { id: "event-1", sent_at: "2026-12-28T05:00:00.000Z", claim_id: "claim-b" },
      { id: "event-2", sent_at: "2026-12-28T05:00:00.000Z", claim_id: "claim-b" },
    ]);
    await repository.releaseClaim("claim-b");
    expect(rows().every((row) => row.claim_id === "claim-b")).toBe(true);
  });
});
