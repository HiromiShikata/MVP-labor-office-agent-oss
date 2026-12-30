import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { migratedDatabaseImage } from "../../migrated-database-template";

type Database = {
  exec(sql: string): void;
  prepare(sql: string): { all(...values: unknown[]): unknown[] };
  serialize(): Uint8Array;
  deserialize(image: Uint8Array): void;
  close(): void;
};

describe("migration 0014 tenant SSO", () => {
  it("creates both tenant SSO tables with the contract columns", () => {
    const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as { DatabaseSync: new (path: string) => Database };
    const database = new DatabaseSync(":memory:");
    database.deserialize(migratedDatabaseImage());
    const columns = (table: string) =>
      database
        .prepare(`PRAGMA table_info(${table})`)
        .all()
        .map((column) => (column as { name: string }).name);
    expect(columns("tenant_sso_connections")).toEqual([
      "tenant_id",
      "provider",
      "client_id",
      "client_secret_ciphertext",
      "microsoft_tenant_id",
      "allowed_email_domain",
      "updated_at",
    ]);
    expect(columns("tenant_sso_login_attempts")).toEqual(["state_digest", "tenant_id", "nonce", "code_verifier", "created_at", "expires_at"]);
    database.close();
  });
});
