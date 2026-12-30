import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { migratedDatabaseImage } from "../../migrated-database-template";
import { D1UserSessionRepository } from "./D1UserSessionRepository";

type Statement = { get(...values: unknown[]): unknown; run(...values: unknown[]): unknown };
type Database = {
  exec(sql: string): void;
  prepare(sql: string): Statement;
  serialize(): Uint8Array;
  deserialize(image: Uint8Array): void;
  close(): void;
};
const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as { DatabaseSync: new (path: string) => Database };
function migrated() {
  const database = new DatabaseSync(":memory:");
  database.deserialize(migratedDatabaseImage());
  const d1 = {
    prepare(sql: string) {
      let values: unknown[] = [];
      const statement = {
        bind(...next: unknown[]) {
          values = next;
          return statement;
        },
        async first<T>() {
          return (database.prepare(sql).get(...values) as T | undefined) ?? null;
        },
        async run() {
          database.prepare(sql).run(...values);
          return { success: true };
        },
      };
      return statement;
    },
  } as unknown as D1Database;
  return { database, d1 };
}

describe("D1UserSessionRepository", () => {
  it("creates, finds, and deletes a session by digest", async () => {
    const { database, d1 } = migrated();
    database
      .prepare("INSERT INTO users(id,tenant_id,email,role,created_at) VALUES (?,?,?,?,?)")
      .run("u", null, "s@example.com", "SuperAdmin", "2026-12-27T00:00:00.000Z");
    const repository = new D1UserSessionRepository(d1);
    const session = { tokenDigest: "digest", userId: "u", createdAt: "2026-12-27T00:00:00.000Z", expiresAt: "2027-01-03T00:00:00.000Z" };
    await repository.create(session);
    await expect(repository.findByTokenDigest("digest")).resolves.toEqual(session);
    await repository.deleteByTokenDigest("digest");
    await expect(repository.findByTokenDigest("digest")).resolves.toBeNull();
    database.close();
  });
});
