import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { migratedDatabaseImage } from "../../migrated-database-template";

type Database = {
  deserialize(image: Uint8Array): void;
  prepare(sql: string): { all(...values: unknown[]): unknown[] };
  close(): void;
};

const migratedDatabase = () => {
  const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as { DatabaseSync: new (path: string) => Database };
  const database = new DatabaseSync(":memory:");
  database.deserialize(migratedDatabaseImage());
  return database;
};

describe("migration 0017 tenant two-factor", () => {
  it("creates the four tables with the contract columns", () => {
    const database = migratedDatabase();
    const expectedColumns: Record<string, string[]> = {
      user_two_factors: ["user_id", "tenant_id", "secret_ciphertext", "enabled_at", "last_used_step", "created_at", "updated_at"],
      user_two_factor_recovery_codes: ["id", "user_id", "code_digest", "used_at", "created_at"],
      two_factor_login_challenges: ["token_digest", "user_id", "expires_at", "consumed_at", "created_at"],
      login_throttle_counters: ["scope_key", "tenant_id", "failure_count", "window_started_at", "locked_until"],
    };
    for (const [table, columns] of Object.entries(expectedColumns)) {
      expect(
        database
          .prepare(`PRAGMA table_info(${table})`)
          .all()
          .map((row) => (row as { name: string }).name),
      ).toEqual(columns);
    }
    database.close();
  });
});
