import { webcrypto } from "node:crypto";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { migratedTemplate } from "../migrated-database-template";
import app from "./index";

type SqliteDatabase = {
  deserialize(image: Uint8Array): void;
  prepare(sql: string): { get(...values: unknown[]): unknown; run(...values: unknown[]): unknown };
};
type D1DatabaseLike = {
  prepare(sql: string): { bind(...values: unknown[]): { first<T>(): Promise<T | null>; run(): Promise<unknown> } };
  batch(statements: Array<{ run(): Promise<unknown> }>): Promise<unknown[]>;
};
const databaseConstructor = createRequire(import.meta.url)("node:sqlite").DatabaseSync as new (path: string) => SqliteDatabase;
const createD1Database = (database: SqliteDatabase): D1DatabaseLike => ({
  prepare(sql) {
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
        return database.prepare(sql).run(...values);
      },
    };
    return statement;
  },
  async batch(statements) {
    const results: unknown[] = [];
    for (const statement of statements) results.push(await statement.run());
    return results;
  },
});
const seed = () => {
  Object.defineProperty(globalThis, "crypto", { value: webcrypto, configurable: true });
  const { image, passwordHash } = migratedTemplate();
  const database = new databaseConstructor(":memory:");
  database.deserialize(image);
  database.prepare("INSERT INTO tenants(id,name,created_at) VALUES (?,?,?)").run("tenant-a", "Tenant A", "2026-12-28T00:00:00.000Z");
  database
    .prepare("INSERT INTO users(id,tenant_id,email,password_hash,role,created_at) VALUES (?,?,?,?,?,?)")
    .run("owner-a", "tenant-a", "owner@example.test", passwordHash, "Owner", "2026-12-28T00:00:00.000Z");
  return { db: createD1Database(database) };
};
const login = async (db: D1DatabaseLike) => {
  const response = await app.request(
    "/api/auth/login",
    { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: "owner@example.test", password: "password" }) },
    {
      DB: db,
      TENANT_AUTH_ENABLED: "true",
      CREDENTIAL_ATTEMPT_LIMIT: "disabled",
      LOGIN_THROTTLE_ACCOUNT_MAX_FAILURES: "5",
      LOGIN_THROTTLE_IP_MAX_FAILURES: "5",
      LOGIN_THROTTLE_WINDOW_SECONDS: "60",
      LOGIN_THROTTLE_LOCK_SECONDS: "300",
    } as never,
  );
  expect(response.status).toBe(200);
  return response.headers.get("set-cookie")?.split(";", 1)[0] ?? "";
};
const confirmation = async (bindings: Record<string, string>) => {
  const { db } = seed();
  return app.request("/api/application/confirmation", { headers: { cookie: await login(db) } }, {
    DB: db,
    TENANT_AUTH_ENABLED: "true",
    CREDENTIAL_ATTEMPT_LIMIT: "disabled",
    LOGIN_THROTTLE_ACCOUNT_MAX_FAILURES: "5",
    LOGIN_THROTTLE_IP_MAX_FAILURES: "5",
    LOGIN_THROTTLE_WINDOW_SECONDS: "60",
    LOGIN_THROTTLE_LOCK_SECONDS: "300",
    ...bindings,
  } as never);
};

describe("application confirmation route", () => {
  it("C6 returns every confirmation field with configured values and 90-day retention", async () => {
    const response = await confirmation({
      PRODUCT_NAME: "Labor Office Agent",
      PRICE_MONTHLY_TAX_INCLUDED_YEN: "33000",
      PRICE_MONTHLY_TAX_EXCLUDED_YEN: "30000",
      AI_ANSWER_MONTHLY_LIMIT: "3000",
      USER_LIMIT: "unlimited",
    });
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      productName: "Labor Office Agent",
      usage: { aiAnswerMonthlyLimit: 3000, userLimit: "unlimited" },
      price: { taxIncludedYen: 33000, taxExcludedYen: 30000, consumptionTaxRate: 0.1 },
      paymentTiming: expect.any(String),
      paymentMethod: expect.any(String),
      serviceStartTiming: expect.any(String),
      autoRenewal: expect.any(String),
      cancellationTerms: "解約を申告した時点から自動更新を停止します。払い済みの期間の末日まで利用でき、期間の途中で解約しても払い済みの料金は返金しません。",
      dataRetentionDaysAfterContractEnd: 90,
    });
  });

  it.each(["PRODUCT_NAME", "PRICE_MONTHLY_TAX_INCLUDED_YEN", "PRICE_MONTHLY_TAX_EXCLUDED_YEN", "AI_ANSWER_MONTHLY_LIMIT", "USER_LIMIT"])(
    "C6 names missing binding %s",
    async (missing) => {
      const bindings: Record<string, string> = {
        PRODUCT_NAME: "Labor Office Agent",
        PRICE_MONTHLY_TAX_INCLUDED_YEN: "33000",
        PRICE_MONTHLY_TAX_EXCLUDED_YEN: "30000",
        AI_ANSWER_MONTHLY_LIMIT: "3000",
        USER_LIMIT: "unlimited",
      };
      delete bindings[missing];
      const response = await confirmation(bindings);
      expect(response.status).toBe(500);
      expect((await response.json()).error).toContain(missing);
    },
  );

  it("C6 rejects a tax calculation that does not match ten percent", async () => {
    const response = await confirmation({
      PRODUCT_NAME: "Labor Office Agent",
      PRICE_MONTHLY_TAX_INCLUDED_YEN: "33001",
      PRICE_MONTHLY_TAX_EXCLUDED_YEN: "30000",
      AI_ANSWER_MONTHLY_LIMIT: "3000",
      USER_LIMIT: "10",
    });
    expect(response.status).toBe(500);
    expect((await response.json()).error).toContain("consumption tax");
  });
});
