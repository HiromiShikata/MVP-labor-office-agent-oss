import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { D1UserClientRepository } from "./D1UserClientRepository";

type SqliteDatabase = {
  exec(sql: string): void;
  prepare(sql: string): { all(...values: unknown[]): unknown[]; run(...values: unknown[]): unknown };
  close(): void;
};

describe("D1UserClientRepository", () => {
  it("replaces a user's client set and is idempotent", async () => {
    const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as { DatabaseSync: new (path: string) => SqliteDatabase };
    const database = new DatabaseSync(":memory:");
    database.exec("CREATE TABLE user_clients(user_id TEXT,client_id TEXT,PRIMARY KEY(user_id,client_id));");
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
      batch: async (statements: Array<{ run(): Promise<unknown> }>) => Promise.all(statements.map((statement) => statement.run())),
    } as unknown as D1Database;
    const repository = new D1UserClientRepository(d1);
    await repository.replaceClientIdsForUser("user-a", ["client-a", "client-a", "client-b"]);
    await expect(repository.listClientIdsForUser("user-a")).resolves.toEqual(["client-a", "client-b"]);
    await repository.replaceClientIdsForUser("user-a", ["client-b"]);
    await expect(repository.listClientIdsForUser("user-a")).resolves.toEqual(["client-b"]);
    database.close();
  });
});
