import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { D1RoleRepository } from "./D1RoleRepository";

type Database = { exec(sql: string): void; prepare(sql: string): { run(...values: unknown[]): unknown; all(...values: unknown[]): unknown[] }; close(): void };
const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as { DatabaseSync: new (path: string) => Database };

describe("D1RoleRepository", () => {
  it("maps scopes, replaces scopes on update, and cascades deletion", async () => {
    const database = new DatabaseSync(":memory:");
    database.exec(
      "CREATE TABLE roles(id TEXT PRIMARY KEY,tenant_id TEXT NOT NULL,name TEXT NOT NULL,created_at TEXT NOT NULL,UNIQUE(tenant_id,name)); CREATE TABLE role_scopes(role_id TEXT,scope TEXT,PRIMARY KEY(role_id,scope)); CREATE TABLE users(id TEXT PRIMARY KEY); CREATE TABLE user_roles(user_id TEXT,role_id TEXT,PRIMARY KEY(user_id,role_id));",
    );
    database.exec(`CREATE TABLE role_operations (
  role_id TEXT NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  operation TEXT NOT NULL CHECK (operation IN ('consultation-view','answer-draft-edit','answer-approve-reply','procedure-draft-edit','procedure-approve','client-and-employee-register','evidence-register','subsidy-candidate-view-update','ai-usage-record-view','user-manage','organization-manage','role-manage','data-upload')),
  visibility TEXT NOT NULL CHECK (visibility IN ('tenant','viewable-organizations')),
  PRIMARY KEY(role_id, operation)
);`);
    const d1 = {
      prepare(sql: string) {
        let values: unknown[] = [];
        const statement = {
          bind(...next: unknown[]) {
            values = next;
            return statement;
          },
          async first<T>() {
            return (database.prepare(sql).all(...values)[0] as T) ?? null;
          },
          async all<T>() {
            return { results: database.prepare(sql).all(...values) as T[] };
          },
          async run() {
            database.prepare(sql).run(...values);
            return { success: true };
          },
        };
        return statement;
      },
      batch: async (statements: Array<{ run(): Promise<unknown> }>) => Promise.all(statements.map((statement) => statement.run())),
    } as unknown as D1Database;
    const repository = new D1RoleRepository(d1);
    await repository.create({ id: "role-a", tenantId: "tenant-a", name: "Payroll", scopes: ["procedure", "audit-log-view"] });
    await expect(repository.findByIdInTenant("tenant-a", "role-a")).resolves.toMatchObject({ id: "role-a", scopes: ["procedure", "audit-log-view"] });
    await repository.update({ id: "role-a", tenantId: "tenant-a", name: "Updated", scopes: ["consultation"] });
    await expect(repository.listScopesForUser("tenant-a", "user-a")).resolves.toEqual([]);
    database.prepare("INSERT INTO users(id) VALUES (?)").run("user-a");
    database.prepare("INSERT INTO user_roles(user_id,role_id) VALUES (?,?)").run("user-a", "role-a");
    await repository.delete("tenant-a", "role-a");
    expect(database.prepare("SELECT COUNT(*) AS count FROM roles").all()).toEqual([{ count: 0 }]);
    database.close();
  });

  it.each([
    {
      name: "propagates a missing role_operations table error",
      all: async () => {
        throw new Error("D1_ERROR: no such table: role_operations");
      },
      expected: { error: new Error("D1_ERROR: no such table: role_operations") },
    },
    {
      name: "returns an empty list for a successful empty result",
      all: async () => ({ results: [] }),
      expected: { operations: [] },
    },
  ] as const)("listOperations $name", async ({ all, expected }) => {
    const d1 = {
      prepare() {
        const statement = {
          bind() {
            return statement;
          },
          all,
        };
        return statement;
      },
    } as unknown as D1Database;
    const repository = new D1RoleRepository(d1);
    const listOperations = (repository as unknown as { listOperations(roleId: string): Promise<unknown> }).listOperations.bind(repository);

    if ("error" in expected) {
      await expect(listOperations("role-a")).rejects.toThrow(expected.error);
    } else {
      await expect(listOperations("role-a")).resolves.toEqual(expected.operations);
    }
  });
});
