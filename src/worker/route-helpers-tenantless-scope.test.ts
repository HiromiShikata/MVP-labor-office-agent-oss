import { webcrypto } from "node:crypto";
import { createRequire } from "node:module";
import { beforeAll, describe, expect, it } from "vitest";
import { migratedTemplate } from "../migrated-database-template";
import { viewableClientIds } from "./route-helpers";

type Sqlite = {
  deserialize(image: Uint8Array): void;
  prepare(sql: string): { get(...values: unknown[]): unknown; all(...values: unknown[]): unknown[]; run(...values: unknown[]): unknown };
};

const makeD1 = (database: Sqlite) => ({
  prepare(sql: string) {
    let values: unknown[] = [];
    const statement = {
      bind(...next: unknown[]) {
        values = next;
        return statement;
      },
      async first() {
        return database.prepare(sql).get(...values) ?? null;
      },
      async all() {
        return { results: database.prepare(sql).all(...values) };
      },
      async run() {
        return database.prepare(sql).run(...values);
      },
    };
    return statement;
  },
  async batch(statements: Array<{ run(): Promise<unknown> }>) {
    for (const statement of statements) await statement.run();
    return [];
  },
});

// A user without a tenant, in no client scope, with a role other than Owner or
// SuperAdmin. With the web screens flag off, the route table is main's table, so
// the scope must fall back to the session's client ids, which is an empty list
// here. The regression returned undefined, which crashed the list routes with 500.
const tenantlessUser = { id: "tenantless", tenantId: null, role: "Member" } as never;

const scopeContext = (database: ReturnType<typeof makeD1>, path: string) =>
  ({
    req: { raw: new Request(`http://localhost${path}`) },
    env: { DB: database } as never,
    get: (name: string) => (name === "user" ? tenantlessUser : null),
  }) as never;

let database: ReturnType<typeof makeD1>;

beforeAll(() => {
  Object.defineProperty(globalThis, "crypto", { value: webcrypto, configurable: true });
  const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as { DatabaseSync: new (path: string) => Sqlite };
  const sqlite = new DatabaseSync(":memory:");
  sqlite.deserialize(migratedTemplate().image);
  database = makeD1(sqlite);
});

describe("viewableClientIds for a tenant-less user with the web screens flag off", () => {
  const cases: ReadonlyArray<{ method: string; path: string; expected: readonly string[] }> = [
    { method: "GET", path: "/api/employees", expected: [] },
    { method: "GET", path: "/api/consultations", expected: [] },
    { method: "GET", path: "/api/procedures", expected: [] },
    { method: "GET", path: "/api/grant-candidates", expected: [] },
  ];
  for (const { path, expected } of cases) {
    it(`returns the session client ids, not undefined, for ${path}`, async () => {
      expect(await viewableClientIds(scopeContext(database, path))).toEqual(expected);
    });
  }
});
