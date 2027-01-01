import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { D1EmployeeRepository } from "./D1EmployeeRepository";

type SqlitePreparedStatement = { get(...parameters: unknown[]): unknown; all(...parameters: unknown[]): unknown[]; run(...parameters: unknown[]): unknown };
type SqliteDatabase = { exec(sql: string): void; prepare(sql: string): SqlitePreparedStatement; close(): void };
const requireFromTest = createRequire(import.meta.url);
const { DatabaseSync } = requireFromTest("node:sqlite") as { DatabaseSync: new (path: string) => SqliteDatabase };
const migrationsDirectory = fileURLToPath(new URL("../../../migrations", import.meta.url));

function createMigratedD1(): { database: SqliteDatabase; d1: D1Database } {
  const database = new DatabaseSync(":memory:");
  for (const name of readdirSync(migrationsDirectory)
    .filter((name) => name.endsWith(".sql"))
    .sort()) {
    database.exec(readFileSync(`${migrationsDirectory}/${name}`, "utf8"));
  }
  const d1 = {
    prepare(sql: string) {
      let parameters: unknown[] = [];
      const statement = {
        bind(...values: unknown[]) {
          parameters = values;
          return statement;
        },
        async all<T>() {
          return { results: database.prepare(sql).all(...parameters) as T[] };
        },
      };
      return statement;
    },
  } as unknown as D1Database;
  return { database, d1 };
}

describe("D1EmployeeRepository", () => {
  it("filters by client and display name, orders by display name, pages, and reports total", async () => {
    const { database, d1 } = createMigratedD1();
    database
      .prepare("INSERT INTO clients(id,name,prefecture,municipality,industry,employee_band,created_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .run("c1", "Client", "千葉県", "勝浦市", "食品", "1-10", "2026-01-01");
    database
      .prepare("INSERT INTO clients(id,name,prefecture,municipality,industry,employee_band,created_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .run("c2", "Other", "東京都", "港区", "製造", "1-10", "2026-01-01");
    database
      .prepare("INSERT INTO employees(id,client_id,display_name,hired_on,left_on,employment_type) VALUES (?, ?, ?, ?, ?, ?)")
      .run("e1", "c1", "Zoe", "2024-01-01", null, "full_time");
    database
      .prepare("INSERT INTO employees(id,client_id,display_name,hired_on,left_on,employment_type) VALUES (?, ?, ?, ?, ?, ?)")
      .run("e2", "c1", "Alice", "2025-01-01", null, "part_time");
    database
      .prepare("INSERT INTO employees(id,client_id,display_name,hired_on,left_on,employment_type) VALUES (?, ?, ?, ?, ?, ?)")
      .run("e3", "c2", "Alice Other", "2025-01-01", null, "full_time");

    const result = await new D1EmployeeRepository(d1).list({ clientId: "c1", query: "A", limit: 20, offset: 0 });

    expect(result).toEqual({
      records: [{ id: "e2", clientId: "c1", displayName: "Alice", hiredOn: "2025-01-01", leftOn: null, employmentType: "part_time" }],
      total: 1,
    });
    database.close();
  });
});
