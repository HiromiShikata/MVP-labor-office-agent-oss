import { webcrypto } from "node:crypto";
import { createRequire } from "node:module";
import { afterEach, describe, expect, it, vi } from "vitest";
import { D1OperatorErrorEventRepository } from "../adapter/d1/D1OperatorErrorEventRepository";
import { createSesMailSenderFromEnv } from "../adapter/ses/createSesMailSenderFromEnv";
import { sendDailyOperatorDigest } from "../domain/error-notification/send-daily-operator-digest";
import { migratedTemplate } from "../migrated-database-template";
import app from "./index";

type SqliteDatabase = {
  exec(sql: string): void;
  deserialize(image: Uint8Array): void;
  prepare(sql: string): { all(...values: unknown[]): unknown[]; get(...values: unknown[]): unknown; run(...values: unknown[]): unknown };
  close(): void;
};
type D1DatabaseLike = {
  prepare(sql: string): {
    bind(...values: unknown[]): { first<T>(): Promise<T | null>; all<T>(): Promise<{ results: T[] }>; run(): Promise<unknown> };
  };
  batch(statements: Array<{ run(): Promise<unknown> }>): Promise<unknown[]>;
};

const SES_ENV = {
  SES_REGION: "us-east-1",
  SES_ACCESS_KEY_ID: "AKIDTEST",
  SES_SECRET_ACCESS_KEY: "secret-value",
  MAIL_FROM_ADDRESS: "from@example.test",
  OPERATOR_NOTIFICATION_ADDRESS: "operator@example.test",
};
const OPERATOR_TABLE = "operator_http_error_events";

const createDatabase = (): SqliteDatabase => {
  Object.defineProperty(globalThis, "crypto", { value: webcrypto, configurable: true });
  const { image } = migratedTemplate();
  const database = new (createRequire(import.meta.url)("node:sqlite").DatabaseSync as new (path: string) => SqliteDatabase)(":memory:");
  database.deserialize(image);
  return database;
};

const failingEverywhere: D1DatabaseLike = {
  prepare() {
    throw new Error("database unavailable");
  },
  async batch() {
    throw new Error("database unavailable");
  },
};

const failingExceptOperatorTable = (database: SqliteDatabase): D1DatabaseLike => {
  const prepare = (sql: string) => {
    if (!sql.includes(OPERATOR_TABLE)) throw new Error("database unavailable");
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
        const result = database.prepare(sql).run(...values) as { changes: number };
        return { success: true, meta: { changes: result.changes } };
      },
    };
    return statement;
  };
  return {
    prepare,
    async batch() {
      throw new Error("database unavailable");
    },
  } as D1DatabaseLike;
};

const seedOwner = async (database: SqliteDatabase) => {
  const { passwordHash: hash } = migratedTemplate();
  const now = new Date().toISOString();
  database.prepare("INSERT INTO tenants(id,name,created_at,contract_ended_at) VALUES (?,?,?,?)").run("tenant-a", "Tenant A", now, null);
  database
    .prepare("INSERT INTO users(id,tenant_id,email,password_hash,role,created_at) VALUES (?,?,?,?,?,?)")
    .run("user-a", "tenant-a", "user@example.test", hash, "Owner", now);
};

const loginCookie = async (database: SqliteDatabase) => {
  const response = await app.request(
    "/api/auth/login",
    { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: "user@example.test", password: "password" }) },
    {
      DB: d1From(database),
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

const d1From = (database: SqliteDatabase): D1DatabaseLike => ({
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
        const result = database.prepare(sql).run(...values) as { changes: number };
        return { success: true, meta: { changes: result.changes } };
      },
    };
    return statement;
  },
  async batch(statements) {
    for (const statement of statements) await statement.run();
    return [];
  },
});

const stubSes = (status: number) => {
  const calls: Array<{ url: string; body: string }> = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: { body: string }) => {
      calls.push({ url: String(url), body: init.body });
      return new Response(status === 200 ? "{}" : "denied", { status });
    }),
  );
  return calls;
};

const unsentRows = (database: SqliteDatabase) =>
  database.prepare("SELECT route_kind,error_kind,sent_at FROM operator_http_error_events ORDER BY occurred_at").all() as Array<{
    route_kind: string;
    error_kind: string;
    sent_at: string | null;
  }>;

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("operator error notification wiring", () => {
  it("keeps the flag-OFF unhandled error response and sends nothing", async () => {
    const calls = stubSes(200);
    const response = await app.request("/api/procedures?clientId=client-a", { headers: { authorization: `Basic ${btoa("office:secret")}` } }, {
      DB: failingEverywhere,
      TENANT_AUTH_ENABLED: "false",
      BASIC_AUTH_USERNAME: "office",
      BASIC_AUTH_PASSWORD: "secret",
      ...SES_ENV,
    } as never);
    expect(response.status).toBe(500);
    await expect(response.text()).resolves.toBe("Internal Server Error");
    expect(calls).toEqual([]);
  });

  it("stores a sanitized event for a flag-ON unhandled error and keeps the response unchanged even when mail is refused", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const calls = stubSes(403);
    const database = createDatabase();
    await seedOwner(database);
    const cookie = await loginCookie(database);
    const response = await app.request("/api/tenant/data-export", { headers: { cookie } }, {
      DB: failingExceptOperatorTable(database),
      TENANT_AUTH_ENABLED: "true",
      CREDENTIAL_ATTEMPT_LIMIT: "disabled",
      ...SES_ENV,
    } as never);
    expect(response.status).toBe(500);
    await expect(response.text()).resolves.toBe("Internal Server Error");
    expect(calls).toEqual([]);
    expect(unsentRows(database)).toEqual([{ route_kind: "/api/tenant/data-export", error_kind: "Error", sent_at: null }]);
    database.close();
  }, 30000);

  it("sends the immediate notice and the daily digest from a failed scheduled run, then marks the digested events sent", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const database = createDatabase();
    await seedOwner(database);
    const cookie = await loginCookie(database);
    const failingDb = failingExceptOperatorTable(database);
    await app.request("/api/tenant/data-export", { headers: { cookie } }, {
      DB: failingDb,
      TENANT_AUTH_ENABLED: "true",
      CREDENTIAL_ATTEMPT_LIMIT: "disabled",
      ...SES_ENV,
    } as never);
    const calls = stubSes(200);
    await expect(
      app.scheduled({ scheduledTime: Date.now(), cron: "17 3 * * *" }, {
        DB: failingDb,
        TENANT_AUTH_ENABLED: "true",
        CREDENTIAL_ATTEMPT_LIMIT: "disabled",
        ...SES_ENV,
      } as never),
    ).rejects.toThrow("database unavailable");
    expect(calls).toHaveLength(2);
    expect(calls[0].url).toBe("https://email.us-east-1.amazonaws.com/v2/email/outbound-emails");
    expect(calls[0].body).toContain("route: cron");
    expect(calls[0].body).not.toContain("17 3 * * *");
    expect(calls[1].body).toContain("route: /api/tenant/data-export");
    expect(calls[1].body).toContain("count: 1");
    expect(calls.map((call) => call.body).join("\n")).not.toContain("secret-value");
    expect(unsentRows(database).every((row) => row.sent_at !== null)).toBe(true);
    database.close();
  }, 30000);

  it("rethrows the original scheduled error when the immediate notice cannot be sent", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const calls = stubSes(403);
    await expect(
      app.scheduled({ scheduledTime: Date.now(), cron: "17 3 * * *" }, {
        DB: failingEverywhere,
        TENANT_AUTH_ENABLED: "true",
        CREDENTIAL_ATTEMPT_LIMIT: "disabled",
        ...SES_ENV,
      } as never),
    ).rejects.toThrow("database unavailable");
    expect(calls).toHaveLength(1);
    expect(consoleError).toHaveBeenCalledWith("operator error notice send failed", expect.anything());
  });

  it("sends one digest mail and marks each event once when two digest runs overlap on the D1 database", async () => {
    const database = createDatabase();
    const calls = stubSes(200);
    const repository = new D1OperatorErrorEventRepository(d1From(database) as unknown as D1Database);
    await repository.save({ occurredAt: "2026-12-28T01:00:00.000Z", routeKind: "/api/items/:id", errorKind: "Error" });
    await repository.save({ occurredAt: "2026-12-28T02:00:00.000Z", routeKind: "/api/items/:id", errorKind: "Error" });
    let claimCount = 0;
    const deps = {
      enabled: true,
      eventRepository: repository,
      loadMailConfig: () => ({ sender: createSesMailSenderFromEnv(SES_ENV), operatorAddress: SES_ENV.OPERATOR_NOTIFICATION_ADDRESS }),
      now: () => new Date("2026-12-28T05:00:00.000Z"),
      newId: () => {
        claimCount += 1;
        return `claim-${claimCount}`;
      },
    };
    await Promise.all([sendDailyOperatorDigest(deps), sendDailyOperatorDigest(deps)]);
    expect(calls).toHaveLength(1);
    expect(calls[0].body).toContain("count: 2");
    expect(unsentRows(database).map((row) => row.sent_at)).toEqual(["2026-12-28T05:00:00.000Z", "2026-12-28T05:00:00.000Z"]);
    database.close();
  }, 30000);

  it("sends nothing from a failed scheduled run when the flag is OFF", async () => {
    const calls = stubSes(200);
    await expect(
      app.scheduled({ scheduledTime: Date.now(), cron: "17 3 * * *" }, { DB: failingEverywhere, TENANT_AUTH_ENABLED: "false", ...SES_ENV } as never),
    ).resolves.toBeUndefined();
    expect(calls).toEqual([]);
  });

  it("reports a missing operator address as a logged configuration failure without changing the scheduled error", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const calls = stubSes(200);
    const { OPERATOR_NOTIFICATION_ADDRESS: _omitted, ...withoutOperator } = SES_ENV;
    await expect(
      app.scheduled({ scheduledTime: Date.now(), cron: "17 3 * * *" }, {
        DB: failingEverywhere,
        TENANT_AUTH_ENABLED: "true",
        CREDENTIAL_ATTEMPT_LIMIT: "disabled",
        ...withoutOperator,
      } as never),
    ).rejects.toThrow("database unavailable");
    expect(calls).toEqual([]);
    expect(consoleError).toHaveBeenCalledWith("operator error notice send failed", expect.anything());
  });
});
