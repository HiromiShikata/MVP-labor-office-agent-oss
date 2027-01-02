import { createRequire } from "node:module";
import { migratedDatabaseImage } from "../../migrated-database-template";

type SqliteStatement = { all(...values: unknown[]): unknown[]; get(...values: unknown[]): unknown; run(...values: unknown[]): { changes: number | bigint } };
export type SqliteDatabase = { exec(sql: string): void; prepare(sql: string): SqliteStatement; deserialize(image: Uint8Array): void; close(): void };

const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as { DatabaseSync: new (path: string) => SqliteDatabase };

export const tenantOwnerSeedSql = `
  INSERT INTO tenants(id,name,created_at) VALUES ('tenant-a','Tenant A','2026-01-01T00:00:00.000Z'),('tenant-b','Tenant B','2026-01-01T00:00:00.000Z');
  INSERT INTO users(id,tenant_id,email,password_hash,role,created_at) VALUES
    ('owner-a','tenant-a','owner-a@example.test','hash-a','Owner','2026-01-01T00:00:00.000Z'),
    ('owner-b','tenant-b','owner-b@example.test','hash-b','Owner','2026-01-01T00:00:00.000Z');
`;

export const createMigratedSqliteDatabase = (seedSql: string = tenantOwnerSeedSql): SqliteDatabase => {
  const database = new DatabaseSync(":memory:");
  database.deserialize(migratedDatabaseImage());
  database.exec(seedSql);
  return database;
};

export const sqliteAsD1 = (database: SqliteDatabase): D1Database =>
  ({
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
        async all<T>() {
          return { results: database.prepare(sql).all(...values) as T[] };
        },
        async run() {
          const result = database.prepare(sql).run(...values);
          return { success: true, meta: { changes: Number(result.changes) } };
        },
      };
      return statement;
    },
    async batch(statements: Array<{ run(): Promise<unknown> }>) {
      database.exec("BEGIN");
      try {
        const results = [];
        for (const statement of statements) results.push(await statement.run());
        database.exec("COMMIT");
        return results;
      } catch (error) {
        database.exec("ROLLBACK");
        throw error;
      }
    },
  }) as unknown as D1Database;
