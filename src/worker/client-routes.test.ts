import { createRequire } from "node:module";
import { describe, expect, it, vi } from "vitest";
import { migratedDatabaseImage } from "../migrated-database-template";
import app from "./index";

type SqliteStatement = { all(...values: unknown[]): unknown[]; get(...values: unknown[]): unknown; run(...values: unknown[]): { changes: number } };
type SqliteDatabase = { deserialize(image: Uint8Array): void; prepare(sql: string): SqliteStatement };
type D1Statement = {
  bind(...values: unknown[]): D1Statement;
  all<T>(): Promise<{ results: T[] }>;
  first<T>(): Promise<T | null>;
  run(): Promise<{ meta: { changes: number } }>;
};

const DatabaseSync = (createRequire(import.meta.url)("node:sqlite") as { DatabaseSync: new (path: string) => SqliteDatabase }).DatabaseSync;

function createDatabase() {
  const database = new DatabaseSync(":memory:");
  database.deserialize(migratedDatabaseImage());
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
        async first<T>() {
          return (database.prepare(sql).get(...values) as T | undefined) ?? null;
        },
        async run() {
          return { meta: database.prepare(sql).run(...values) };
        },
      } as D1Statement;
      return statement;
    },
  };
  return { database, db };
}

const body = { name: "登録先", prefecture: "千葉県", municipality: "勝浦市", industry: "社労士", employeeBand: "1-9" };

describe("client registration without tenant authentication", () => {
  it("returns one stored client across repeated requests and a fresh app instance", async () => {
    const { database, db } = createDatabase();
    const request = (target: typeof app) =>
      target.fetch(
        new Request("http://localhost/api/clients", {
          method: "POST",
          headers: { authorization: `Basic ${btoa("office:secret")}`, "content-type": "application/json" },
          body: JSON.stringify(body),
        }),
        { DB: db, BASIC_AUTH_USERNAME: "office", BASIC_AUTH_PASSWORD: "secret", TENANT_AUTH_ENABLED: "false" } as never,
      );

    const first = await request(app);
    const firstBody = (await first.json()) as { client: { id: string } };
    const second = await request(app);
    const secondBody = (await second.json()) as { client: { id: string } };
    vi.resetModules();
    const freshApp = (await import("./index")).default;
    const third = await request(freshApp);
    const thirdBody = (await third.json()) as { client: { id: string } };

    expect(first.status).toBe(201);
    expect(second.status).toBe(200);
    expect(third.status).toBe(200);
    expect(secondBody.client.id).toBe(firstBody.client.id);
    expect(thirdBody.client.id).toBe(firstBody.client.id);
    expect(database.prepare("SELECT COUNT(*) AS count FROM clients WHERE name=?").get(body.name)).toEqual({ count: 1 });
  });
});
