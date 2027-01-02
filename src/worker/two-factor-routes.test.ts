import { webcrypto } from "node:crypto";
import { createRequire } from "node:module";
import { afterEach, describe, expect, it, vi } from "vitest";
import { computeTotpCode } from "../adapter/crypto/WebCryptoTotp";
import { encodeBase32 } from "../domain/two-factor/base32";
import { migratedTemplate } from "../migrated-database-template";
import app from "./index";

type SqliteStatement = {
  all(...values: unknown[]): unknown[];
  run(...values: unknown[]): { changes: number | bigint };
};
type SqliteDatabase = {
  exec(sql: string): void;
  deserialize(image: Uint8Array): void;
  prepare(sql: string): SqliteStatement;
  close(): void;
};
type D1Result<T> = { success: true; results: T[]; meta: { changes: number } };
type D1Statement = {
  bind(...values: unknown[]): D1Statement;
  first<T>(column?: string): Promise<T | null>;
  all<T>(): Promise<D1Result<T>>;
  run(): Promise<{ success: true; meta: { changes: number } }>;
  execute(): D1Result<unknown>;
};
type D1DatabaseLike = {
  prepare(sql: string): D1Statement;
  batch(statements: D1Statement[]): Promise<D1Result<unknown>[]>;
};

const roundTrip = () => new Promise<void>((resolve) => setImmediate(resolve));

const createD1Database = (database: SqliteDatabase): D1DatabaseLike => {
  const totalChanges = () => Number((database.prepare("SELECT total_changes() AS total").all()[0] as { total: number }).total);
  const statementFor = (sql: string, values: unknown[]): D1Statement => ({
    bind: (...next: unknown[]) => statementFor(sql, next),
    execute() {
      const before = totalChanges();
      const results = database.prepare(sql).all(...values);
      return { success: true, results, meta: { changes: totalChanges() - before } };
    },
    async first<T>(column?: string) {
      await roundTrip();
      const row = database.prepare(sql).all(...values)[0] as Record<string, unknown> | undefined;
      if (!row) return null;
      return (column ? row[column] : row) as T;
    },
    async all<T>() {
      await roundTrip();
      return this.execute() as D1Result<T>;
    },
    async run() {
      await roundTrip();
      const result = database.prepare(sql).run(...values);
      return { success: true as const, meta: { changes: Number(result.changes) } };
    },
  });
  return {
    prepare: (sql) => statementFor(sql, []),
    async batch(statements) {
      await roundTrip();
      database.exec("BEGIN");
      try {
        const results = statements.map((statement) => statement.execute());
        database.exec("COMMIT");
        return results;
      } catch (error) {
        database.exec("ROLLBACK");
        throw error;
      }
    },
  };
};

const settings = {
  TENANT_AUTH_ENABLED: "true",
  CREDENTIAL_ATTEMPT_LIMIT: "disabled",
  TWO_FACTOR_SECRET_KEY: btoa("12345678901234567890123456789012"),
  TWO_FACTOR_ISSUER: "Labor Office",
  LOGIN_THROTTLE_ACCOUNT_MAX_FAILURES: "3",
  LOGIN_THROTTLE_IP_MAX_FAILURES: "3",
  LOGIN_THROTTLE_WINDOW_SECONDS: "60",
  LOGIN_THROTTLE_LOCK_SECONDS: "300",
};
const generousLimits = { LOGIN_THROTTLE_ACCOUNT_MAX_FAILURES: "100", LOGIN_THROTTLE_IP_MAX_FAILURES: "100" };
const accountLimitOnly = { LOGIN_THROTTLE_IP_MAX_FAILURES: "100" };
const startedAt = "2026-12-27T00:00:00.000Z";
const ownerEmail = "owner@example.test";
const secondEmail = "second@example.test";
const exampleSecretBase32 = encodeBase32(new TextEncoder().encode("12345678901234567890"));
const exampleSecret = new TextEncoder().encode("12345678901234567890");
const corruptCiphertext = btoa("not a valid sealed secret at all");
const otherKey = btoa("abcdefghijklmnopqrstuvwxyzABCDEF");

const openDatabases: SqliteDatabase[] = [];

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  for (const database of openDatabases.splice(0)) database.close();
});

type CallOptions = { method?: "GET" | "POST"; body?: unknown; cookie?: string; ip?: string; env?: Record<string, string> };

const makeHarness = async (overrides: Record<string, string> = {}) => {
  Object.defineProperty(globalThis, "crypto", { value: webcrypto, configurable: true });
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(startedAt));
  const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as { DatabaseSync: new (path: string) => SqliteDatabase };
  const { image, passwordHash } = migratedTemplate();
  const database = new DatabaseSync(":memory:");
  database.deserialize(image);
  database.exec("PRAGMA foreign_keys = ON");
  openDatabases.push(database);
  database.prepare("INSERT INTO tenants(id,name,created_at) VALUES (?,?,?)").run("tenant-a", "Tenant A", startedAt);
  for (const [id, email] of [
    ["user-a", ownerEmail],
    ["user-b", secondEmail],
  ])
    database
      .prepare("INSERT INTO users(id,tenant_id,email,password_hash,role,created_at) VALUES (?,?,?,?,?,?)")
      .run(id, "tenant-a", email, passwordHash, "Owner", startedAt);
  const db = createD1Database(database);
  const call = async (path: string, options: CallOptions = {}) => {
    const method = options.method ?? "POST";
    const headers: Record<string, string> = { "content-type": "application/json" };
    if (options.cookie) headers.cookie = options.cookie;
    if (options.ip) headers["cf-connecting-ip"] = options.ip;
    return app.request(path, { method, headers, body: method === "GET" ? undefined : JSON.stringify(options.body ?? {}) }, {
      DB: db,
      ...settings,
      ...overrides,
      ...options.env,
    } as never);
  };
  const rows = <T = Record<string, unknown>>(sql: string) => database.prepare(sql).all() as T[];
  return { database, db, call, rows };
};
type Harness = Awaited<ReturnType<typeof makeHarness>>;

const sessionCookie = (response: Response) => response.headers.get("set-cookie")?.split(";", 1)[0] ?? "";

const decodeBase32 = (value: string) => {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const bytes: number[] = [];
  let buffer = 0;
  let bits = 0;
  for (const character of value) {
    buffer = ((buffer << 5) | alphabet.indexOf(character)) & 0xffff;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((buffer >> bits) & 0xff);
    }
  }
  return Uint8Array.from(bytes);
};

const totp = (secret: Uint8Array, stepOffset = 0) => computeTotpCode(secret, Math.floor(Date.now() / 1000) + stepOffset * 30);
const wrongTotp = async (secret: Uint8Array) => {
  const valid = await Promise.all([-1, 0, 1].map((offset) => totp(secret, offset)));
  return ["000000", "111111", "222222", "333333"].find((code) => !valid.includes(code)) as string;
};
const advanceSteps = (steps = 1) => vi.setSystemTime(Date.now() + steps * 30_000);

const passwordLogin = (harness: Harness, email = ownerEmail, ip?: string) => harness.call("/api/auth/login", { body: { email, password: "password" }, ip });
const newChallenge = async (harness: Harness, email = ownerEmail, ip?: string) => {
  const response = await passwordLogin(harness, email, ip);
  expect(response.status).toBe(200);
  return ((await response.json()) as { challengeToken: string }).challengeToken;
};
const secondFactor = (harness: Harness, challengeToken: string, factor: { code?: string; recoveryCode?: string }, ip?: string) =>
  harness.call("/api/auth/login/two-factor", { body: { challengeToken, ...factor }, ip });

const startEnrolment = async (harness: Harness, email = ownerEmail) => {
  const cookie = sessionCookie(await passwordLogin(harness, email));
  const response = await harness.call("/api/two-factor/enrollment", { cookie });
  expect(response.status).toBe(201);
  const { otpauthUri } = (await response.json()) as { otpauthUri: string };
  const secretBase32 = new URL(otpauthUri).searchParams.get("secret") ?? "";
  return { cookie, otpauthUri, secretBase32, secret: decodeBase32(secretBase32) };
};
const enrol = async (harness: Harness, email = ownerEmail) => {
  const pending = await startEnrolment(harness, email);
  const response = await harness.call("/api/two-factor/enrollment/confirm", { cookie: pending.cookie, body: { code: await totp(pending.secret) } });
  expect(response.status).toBe(200);
  const { recoveryCodes } = (await response.json()) as { recoveryCodes: string[] };
  return { ...pending, recoveryCodes };
};

const regenerate = (harness: Harness, cookie: string, body: unknown) => harness.call("/api/two-factor/recovery-codes", { cookie, body });
const status = (harness: Harness, cookie: string) => harness.call("/api/two-factor", { method: "GET", cookie });

const expectRefused = async (response: Response, expectedStatus: number, error: string) => {
  expect(response.status).toBe(expectedStatus);
  expect(response.headers.has("set-cookie")).toBe(false);
  await expect(response.json()).resolves.toEqual({ error });
};

describe("two-factor enrolment, challenge and recovery routes", () => {
  it("enrols with the contract otpauth URI, keeps the secret encrypted, and confirms exactly eight recovery codes", async () => {
    const harness = await makeHarness();
    const { cookie, otpauthUri, secret, secretBase32 } = await startEnrolment(harness);
    expect(otpauthUri).toMatch(
      /^otpauth:\/\/totp\/Labor%20Office:owner%40example\.test\?secret=[A-Z2-7]+&issuer=Labor%20Office&algorithm=SHA1&digits=6&period=30$/,
    );
    const [row] = harness.rows<{ secret_ciphertext: string; enabled_at: string | null }>(
      "SELECT secret_ciphertext, enabled_at FROM user_two_factors WHERE user_id='user-a'",
    );
    expect(row.secret_ciphertext).not.toContain(secretBase32);
    expect(row.secret_ciphertext).not.toContain(btoa(String.fromCharCode(...secret)));
    expect(row.enabled_at).toBeNull();
    const wrong = await harness.call("/api/two-factor/enrollment/confirm", { cookie, body: { code: await wrongTotp(secret) } });
    expect(wrong.status).toBe(401);
    const confirmed = await harness.call("/api/two-factor/enrollment/confirm", { cookie, body: { code: await totp(secret) } });
    expect(confirmed.status).toBe(200);
    expect(((await confirmed.json()) as { recoveryCodes: string[] }).recoveryCodes).toHaveLength(8);
    expect(harness.rows("SELECT enabled_at FROM user_two_factors WHERE user_id='user-a'")[0]).not.toEqual({ enabled_at: null });
    expect(harness.rows("SELECT action FROM audit_events WHERE action='auth.two_factor.enable'")).toHaveLength(1);
  });

  it.each([
    ["/api/two-factor/enrollment", {}, 409, "two_factor_already_enabled"],
    ["/api/two-factor/enrollment/confirm", { code: "000000" }, 404, "two_factor_not_pending"],
  ] as const)("returns the enrolment state error for %s", async (path, body, expectedStatus, error) => {
    const harness = await makeHarness();
    const { cookie } = await enrol(harness);
    const response = await harness.call(path, { cookie, body });
    expect(response.status).toBe(expectedStatus);
    await expect(response.json()).resolves.toEqual({ error });
  });

  it("uses a recovery code once and stores only its digest", async () => {
    const harness = await makeHarness();
    const { recoveryCodes } = await enrol(harness);
    const [recoveryCode] = recoveryCodes;
    const confirmed = await secondFactor(harness, await newChallenge(harness), { recoveryCode });
    expect(confirmed.status).toBe(200);
    expect(confirmed.headers.get("set-cookie")).toContain("__Host-session=");
    expect(JSON.stringify(harness.rows("SELECT * FROM user_two_factor_recovery_codes"))).not.toContain(recoveryCode);
    expect(harness.rows("SELECT action FROM audit_events WHERE action='auth.two_factor.recovery_code_use'")).toHaveLength(1);
    await expectRefused(await secondFactor(harness, await newChallenge(harness), { recoveryCode }), 401, "invalid_code");
  });

  it("requires the second factor and consumes a challenge only once", async () => {
    const harness = await makeHarness();
    const { secret } = await enrol(harness);
    advanceSteps();
    const loginResponse = await passwordLogin(harness);
    expect(loginResponse.status).toBe(200);
    const body = (await loginResponse.json()) as { twoFactorRequired: boolean; challengeToken: string };
    expect(body.twoFactorRequired).toBe(true);
    expect(loginResponse.headers.has("set-cookie")).toBe(false);
    expect((await secondFactor(harness, body.challengeToken, { code: await wrongTotp(secret) })).status).toBe(401);
    const success = await secondFactor(harness, body.challengeToken, { code: await totp(secret) });
    expect(success.status).toBe(200);
    expect(success.headers.get("set-cookie")).toContain("__Host-session=");
    advanceSteps();
    await expectRefused(await secondFactor(harness, body.challengeToken, { code: await totp(secret) }), 401, "invalid_challenge");
  });

  it.each([
    ["wrong password", "wrong", true, "invalid_credentials"],
    ["wrong code", "password", false, "invalid_code"],
  ] as const)("rejects disable with a %s", async (_name, password, validCode, error) => {
    const harness = await makeHarness();
    const { cookie, secret } = await enrol(harness);
    advanceSteps();
    const code = validCode ? await totp(secret) : await wrongTotp(secret);
    await expectRefused(await harness.call("/api/two-factor/disable", { cookie, body: { password, code } }), 401, error);
    expect(harness.rows("SELECT user_id FROM user_two_factors")).toHaveLength(1);
  });
});

describe("two-factor routes when the flag is off", () => {
  const routes = [
    ["POST", "/api/two-factor/enrollment"],
    ["POST", "/api/two-factor/enrollment/confirm"],
    ["POST", "/api/two-factor/disable"],
    ["POST", "/api/auth/login/two-factor"],
    ["GET", "/api/two-factor"],
    ["POST", "/api/two-factor/recovery-codes"],
  ] as const;
  const offSettings = { TENANT_AUTH_ENABLED: "false", BASIC_AUTH_USERNAME: "office", BASIC_AUTH_PASSWORD: "secret" };
  const requestInit = (method: "GET" | "POST", headers: Record<string, string> = {}) => ({
    method,
    headers,
    body: method === "GET" ? undefined : "{}",
  });
  it.each(routes)("keeps HTTP Basic auth in front of %s %s when no credentials are sent", async (method, path) => {
    const response = await app.request(path, requestInit(method), offSettings as never);
    expect(response.status).toBe(401);
  });
  it.each(routes)("returns not_found for %s %s with valid Basic credentials", async (method, path) => {
    const response = await app.request(path, requestInit(method, { authorization: `Basic ${btoa("office:secret")}` }), offSettings as never);
    expect(response.status).toBe(404);
    await expect(response.text()).resolves.toBe(JSON.stringify({ error: "not_found" }));
  });
});

describe("two-factor failure, expiry and throttle contracts", () => {
  it("returns byte-identical invalid credentials for a wrong password and an unknown email", async () => {
    const harness = await makeHarness();
    const wrongPassword = await harness.call("/api/auth/login", { body: { email: ownerEmail, password: "wrong" } });
    const unknownEmail = await harness.call("/api/auth/login", { body: { email: "missing@example.test", password: "wrong" } });
    expect(wrongPassword.status).toBe(401);
    expect(await wrongPassword.arrayBuffer()).toEqual(await unknownEmail.arrayBuffer());
  });

  it("logs in a user without two-factor when the two-factor settings are unusable", async () => {
    const harness = await makeHarness();
    const response = await harness.call("/api/auth/login", {
      body: { email: ownerEmail, password: "password" },
      env: { TWO_FACTOR_SECRET_KEY: "", TWO_FACTOR_ISSUER: "" },
    });
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({ user: { email: ownerEmail } });
  });

  it.each([
    ["TWO_FACTOR_SECRET_KEY", undefined],
    ["TWO_FACTOR_ISSUER", undefined],
    ["TWO_FACTOR_SECRET_KEY", btoa("1234567890123456789012345678901")],
  ] as const)("rejects enrolment settings for %s", async (setting, value) => {
    const harness = await makeHarness();
    const cookie = sessionCookie(await passwordLogin(harness));
    const response = await harness.call("/api/two-factor/enrollment", { cookie, env: { [setting]: value } as Record<string, string> });
    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toMatchObject({ error: value === undefined ? "setting_missing" : "setting_invalid", setting });
  });

  it("rejects an expired challenge and does not accept its token as a session", async () => {
    const harness = await makeHarness();
    const { secret } = await enrol(harness);
    advanceSteps();
    const token = await newChallenge(harness);
    expect((await secondFactor(harness, token, { code: await wrongTotp(secret) })).status).toBe(401);
    vi.setSystemTime(Date.now() + 301_000);
    await expectRefused(await secondFactor(harness, token, { code: await totp(secret) }), 401, "invalid_challenge");
    const cookieResponse = await app.request("/api/audit-events", { headers: { cookie: `__Host-session=${token}`, authorization: `Bearer ${token}` } }, {
      DB: harness.db,
      ...settings,
    } as never);
    const noSessionResponse = await app.request("/api/audit-events", {}, { DB: harness.db, ...settings } as never);
    expect(await cookieResponse.arrayBuffer()).toEqual(await noSessionResponse.arrayBuffer());
  });

  it("disables two-factor, removes its rows, audits the action, and then permits password-only login", async () => {
    const harness = await makeHarness();
    const { cookie, secret } = await enrol(harness);
    advanceSteps();
    const response = await harness.call("/api/two-factor/disable", { cookie, body: { password: "password", code: await totp(secret) } });
    expect(response.status).toBe(200);
    expect(harness.rows("SELECT COUNT(*) AS count FROM user_two_factors WHERE user_id='user-a'")).toEqual([{ count: 0 }]);
    expect(harness.rows("SELECT COUNT(*) AS count FROM user_two_factor_recovery_codes WHERE user_id='user-a'")).toEqual([{ count: 0 }]);
    expect(harness.rows("SELECT action FROM audit_events WHERE action='auth.two_factor.disable'")).toHaveLength(1);
    const passwordOnly = await passwordLogin(harness);
    expect(passwordOnly.status).toBe(200);
    expect(passwordOnly.headers.get("set-cookie")).toContain("__Host-session=");
    expect(((await passwordOnly.json()) as { twoFactorRequired?: boolean }).twoFactorRequired).toBeUndefined();
  });

  it("returns not enabled when disabling a user without two-factor", async () => {
    const harness = await makeHarness();
    const cookie = sessionCookie(await passwordLogin(harness));
    const response = await harness.call("/api/two-factor/disable", { cookie, body: { password: "password", code: "123456" } });
    await expectRefused(response, 404, "two_factor_not_enabled");
  });

  it.each([
    ["account", ownerEmail],
    ["unknown", "missing@example.test"],
  ] as const)("locks the %s key with a numeric Retry-After and identical 429 body", async (_kind, email) => {
    const harness = await makeHarness();
    for (let failure = 0; failure < 3; failure++) await harness.call("/api/auth/login", { body: { email, password: "wrong" } });
    const response = await harness.call("/api/auth/login", { body: { email, password: "password" } });
    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toMatch(/^\d+$/);
    await expect(response.json()).resolves.toEqual({ error: "too_many_attempts" });
  });

  it.each([
    ["cf-connecting-ip", { "cf-connecting-ip": "198.51.100.10" }],
    ["first x-forwarded-for", { "x-forwarded-for": "198.51.100.10, 198.51.100.11" }],
    ["unknown", {}],
  ] as const)("locks the client IP selected from %s across different emails", async (_name, headers) => {
    const harness = await makeHarness();
    const requestAs = (email: string, password: string) =>
      app.request(
        "/api/auth/login",
        { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify({ email, password }) },
        { DB: harness.db, ...settings } as never,
      );
    for (const email of ["first@example.test", "second-unknown@example.test", "third@example.test"]) expect((await requestAs(email, "wrong")).status).toBe(401);
    const response = await requestAs(ownerEmail, "password");
    expect(response.status).toBe(429);
    await expect(response.json()).resolves.toEqual({ error: "too_many_attempts" });
    expect(response.headers.get("retry-after")).toMatch(/^\d+$/);
  });

  it("does not lock an account when failures are separated by more than the configured window", async () => {
    const harness = await makeHarness({ LOGIN_THROTTLE_WINDOW_SECONDS: "10" });
    const responseFor = (password: string) => harness.call("/api/auth/login", { body: { email: ownerEmail, password } });
    expect((await responseFor("wrong")).status).toBe(401);
    vi.setSystemTime(Date.now() + 11_000);
    expect((await responseFor("wrong")).status).toBe(401);
    vi.setSystemTime(Date.now() + 11_000);
    expect((await responseFor("wrong")).status).toBe(401);
    expect((await responseFor("password")).status).toBe(200);
  });

  it("resets the account failure count after a successful password login without two-factor", async () => {
    const harness = await makeHarness();
    const wrongPassword = (ip: string) => harness.call("/api/auth/login", { body: { email: ownerEmail, password: "wrong" }, ip });
    expect((await wrongPassword("198.51.100.30")).status).toBe(401);
    expect((await wrongPassword("198.51.100.31")).status).toBe(401);
    const successful = await passwordLogin(harness, ownerEmail, "198.51.100.32");
    expect(successful.status).toBe(200);
    expect(successful.headers.get("set-cookie")).toContain("__Host-session=");
    expect((await wrongPassword("198.51.100.33")).status).toBe(401);
    expect((await wrongPassword("198.51.100.34")).status).toBe(401);
  });
});

describe("two-factor counted failures, audit records", () => {
  it.each([
    ["wrong TOTP", "login-code"],
    ["wrong recovery code", "login-recovery"],
    ["wrong disable password", "disable"],
  ] as const)("counts %s toward the account limit", async (_name, kind) => {
    const harness = await makeHarness();
    const { cookie, secret } = await enrol(harness);
    advanceSteps();
    const challengeToken = kind === "disable" ? "" : await newChallenge(harness);
    const wrongCode = await wrongTotp(secret);
    const code = await totp(secret);
    const attempt = () => {
      if (kind === "login-code") return secondFactor(harness, challengeToken, { code: wrongCode });
      if (kind === "login-recovery") return secondFactor(harness, challengeToken, { recoveryCode: "wrong-code" });
      return harness.call("/api/two-factor/disable", { cookie, body: { password: "wrong", code } });
    };
    for (let failure = 0; failure < 3; failure++) {
      const failed = await attempt();
      expect(failed.status).toBe(401);
      await expect(failed.json()).resolves.not.toEqual({ error: "unauthorized" });
    }
    const throttled = await attempt();
    expect(throttled.status).toBe(429);
    await expect(throttled.json()).resolves.toEqual({ error: "too_many_attempts" });
    expect(throttled.headers.get("retry-after")).toMatch(/^\d+$/);
  });

  it("audits a tenant user's locked account but not an unknown email", async () => {
    const harness = await makeHarness();
    for (let failure = 0; failure < 3; failure++)
      await harness.call("/api/auth/login", { body: { email: ownerEmail, password: "wrong" }, ip: "198.51.100.20" });
    expect(harness.rows("SELECT action,tenant_id FROM audit_events WHERE action='auth.login_throttled'")).toEqual([
      { action: "auth.login_throttled", tenant_id: "tenant-a" },
    ]);
    for (let failure = 0; failure < 3; failure++)
      await harness.call("/api/auth/login", { body: { email: "missing@example.test", password: "wrong" }, ip: "198.51.100.21" });
    expect(harness.rows("SELECT action FROM audit_events WHERE action='auth.login_throttled'")).toHaveLength(1);
  });

  it("audits auth.login after a successful two-factor login", async () => {
    const harness = await makeHarness();
    const { recoveryCodes } = await enrol(harness);
    harness.database.exec("DELETE FROM audit_events");
    const challengeToken = await newChallenge(harness);
    expect((await secondFactor(harness, challengeToken, { recoveryCode: recoveryCodes[0] })).status).toBe(200);
    expect(harness.rows("SELECT action,tenant_id FROM audit_events WHERE action='auth.login'")).toEqual([{ action: "auth.login", tenant_id: "tenant-a" }]);
  });
});

describe("two-factor disable without a session", () => {
  it("refuses an unauthenticated disable and keeps the enabled factor", async () => {
    const harness = await makeHarness();
    const { secret } = await enrol(harness);
    advanceSteps();
    const response = await harness.call("/api/two-factor/disable", { body: { password: "password", code: await totp(secret) } });
    expect(response.status).toBe(401);
    expect(harness.rows("SELECT user_id FROM user_two_factors")).toHaveLength(1);
  });
});

describe("two-factor per-user random secrets", () => {
  it("gives two users different secrets of at least 20 bytes that are not the published example", async () => {
    const harness = await makeHarness();
    const first = await enrol(harness, ownerEmail);
    const second = await enrol(harness, secondEmail);
    expect(first.secretBase32).not.toBe(second.secretBase32);
    for (const enrolled of [first, second]) {
      expect(enrolled.secretBase32).not.toBe(exampleSecretBase32);
      expect(enrolled.secret.length).toBeGreaterThanOrEqual(20);
    }
    advanceSteps();
    for (const [email, enrolled] of [
      [ownerEmail, first],
      [secondEmail, second],
    ] as const) {
      const response = await secondFactor(harness, await newChallenge(harness, email), { code: await totp(enrolled.secret) });
      expect(response.status).toBe(200);
      expect(response.headers.get("set-cookie")).toContain("__Host-session=");
    }
  });

  it("rejects an enrolment confirmation computed from the published example secret", async () => {
    const harness = await makeHarness();
    const { cookie } = await startEnrolment(harness);
    const response = await harness.call("/api/two-factor/enrollment/confirm", { cookie, body: { code: await totp(exampleSecret) } });
    await expectRefused(response, 401, "invalid_code");
  });

  it("rejects a login code computed from the published example secret", async () => {
    const harness = await makeHarness();
    await enrol(harness);
    advanceSteps();
    const response = await secondFactor(harness, await newChallenge(harness), { code: await totp(exampleSecret) });
    await expectRefused(response, 401, "invalid_code");
  });

  it("does not store the secret in plaintext", async () => {
    const harness = await makeHarness();
    const { secret, secretBase32 } = await enrol(harness);
    const stored = JSON.stringify(harness.rows("SELECT * FROM user_two_factors"));
    expect(secretBase32).not.toBe(exampleSecretBase32);
    expect(stored).not.toContain(secretBase32);
    expect(stored).not.toContain(btoa(String.fromCharCode(...secret)));
    expect(stored).not.toContain(Buffer.from(secret).toString("hex"));
  });
});

describe("two-factor unreadable stored secret", () => {
  const describeLogged = (value: unknown) =>
    value instanceof Error ? `${value.message} ${value.stack} ${JSON.stringify(value)}` : typeof value === "string" ? value : JSON.stringify(value);

  it.each([
    ["corrupt ciphertext", "login with the correct code"],
    ["corrupt ciphertext", "login with the published example code"],
    ["corrupt ciphertext", "login with an issued recovery code"],
    ["corrupt ciphertext", "enrolment confirm"],
    ["corrupt ciphertext", "disable"],
    ["corrupt ciphertext", "recovery-code regeneration"],
    ["wrong key", "login with the correct code"],
    ["wrong key", "login with the published example code"],
    ["wrong key", "login with an issued recovery code"],
    ["wrong key", "enrolment confirm"],
    ["wrong key", "disable"],
    ["wrong key", "recovery-code regeneration"],
  ] as const)("answers two_factor_secret_unreadable for %s on %s", async (damage, action) => {
    const harness = await makeHarness(generousLimits);
    const enrolled = action === "enrolment confirm" ? { ...(await startEnrolment(harness)), recoveryCodes: [] } : await enrol(harness);
    advanceSteps();
    const challengeToken = action.startsWith("login") ? await newChallenge(harness) : "";
    if (damage === "corrupt ciphertext")
      harness.database.prepare("UPDATE user_two_factors SET secret_ciphertext=? WHERE user_id='user-a'").run(corruptCiphertext);
    const env: Record<string, string> = damage === "wrong key" ? { TWO_FACTOR_SECRET_KEY: otherKey } : {};
    const code = action === "login with the published example code" ? await totp(exampleSecret) : await totp(enrolled.secret);
    const requests = {
      "login with the correct code": ["/api/auth/login/two-factor", { challengeToken, code }],
      "login with the published example code": ["/api/auth/login/two-factor", { challengeToken, code }],
      "login with an issued recovery code": ["/api/auth/login/two-factor", { challengeToken, recoveryCode: enrolled.recoveryCodes[0] }],
      "enrolment confirm": ["/api/two-factor/enrollment/confirm", { code }],
      disable: ["/api/two-factor/disable", { password: "password", code }],
      "recovery-code regeneration": ["/api/two-factor/recovery-codes", { code }],
    } as const;
    const [path, body] = requests[action];
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const sessionsBefore = harness.rows("SELECT token_digest FROM user_sessions").length;
    const response = await harness.call(path, { body, cookie: action.startsWith("login") ? "" : enrolled.cookie, env });
    await expectRefused(response, 500, "two_factor_secret_unreadable");
    expect(harness.rows("SELECT token_digest FROM user_sessions")).toHaveLength(sessionsBefore);
    expect(logged).toHaveBeenCalled();
    const output = logged.mock.calls.flat().map(describeLogged).join("\n");
    expect(output).not.toContain(enrolled.secretBase32);
    expect(output).not.toContain(btoa(String.fromCharCode(...enrolled.secret)));
    expect(output).not.toContain(Buffer.from(enrolled.secret).toString("hex"));
  });
});

describe("two-factor treats no test value as special", () => {
  const seedPlaceholderFactor = (harness: Harness) =>
    harness.database
      .prepare("INSERT INTO user_two_factors(user_id,secret_ciphertext,enabled_at,created_at,updated_at) VALUES (?,?,?,?,?)")
      .run("user-a", "ciphertext", startedAt, startedAt, startedAt);

  it.each([
    ["code 123456", { code: "123456" }],
    ["recovery code alpha-bravo", { recoveryCode: "alpha-bravo" }],
  ] as const)("does not log in a placeholder factor with %s", async (_name, factor) => {
    const harness = await makeHarness();
    seedPlaceholderFactor(harness);
    vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await secondFactor(harness, await newChallenge(harness), factor);
    expect(response.headers.has("set-cookie")).toBe(false);
    expect(response.status).not.toBe(200);
    expect(harness.rows("SELECT token_digest FROM user_sessions")).toHaveLength(0);
  });

  it("does not accept a never-issued alpha-bravo recovery code for an enrolled user", async () => {
    const harness = await makeHarness();
    await enrol(harness);
    const response = await secondFactor(harness, await newChallenge(harness), { recoveryCode: "alpha-bravo" });
    await expectRefused(response, 401, "invalid_code");
  });

  it.each([ownerEmail, "missing@example.test"])("never answers 200 for password 'password' without a database for %s", async (email) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await app.request(
      "/api/auth/login",
      { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password: "password" }) },
      { ...settings } as never,
    );
    expect(response.status).not.toBe(200);
  });
});

describe("two-factor single use of a time step", () => {
  it("does not accept the enrolment confirmation code for login", async () => {
    const harness = await makeHarness();
    const { secret } = await enrol(harness);
    const response = await secondFactor(harness, await newChallenge(harness), { code: await totp(secret) });
    await expectRefused(response, 401, "invalid_code");
  });

  it("refuses a used login code on a new challenge and accepts each later step", async () => {
    const harness = await makeHarness(generousLimits);
    const { secret } = await enrol(harness);
    for (let round = 0; round < 3; round++) {
      advanceSteps();
      const code = await totp(secret);
      expect((await secondFactor(harness, await newChallenge(harness), { code })).status).toBe(200);
      await expectRefused(await secondFactor(harness, await newChallenge(harness), { code }), 401, "invalid_code");
    }
  });

  it.each(["disable", "recovery-code regeneration"] as const)("does not accept a used login code for %s", async (action) => {
    const harness = await makeHarness();
    const { cookie, secret } = await enrol(harness);
    advanceSteps();
    const code = await totp(secret);
    expect((await secondFactor(harness, await newChallenge(harness), { code })).status).toBe(200);
    const response =
      action === "disable"
        ? await harness.call("/api/two-factor/disable", { cookie, body: { password: "password", code } })
        : await regenerate(harness, cookie, { code });
    await expectRefused(response, 401, "invalid_code");
    expect(harness.rows("SELECT user_id FROM user_two_factors")).toHaveLength(1);
  });

  it.each([
    [-2, 401],
    [-1, 200],
    [0, 200],
    [1, 200],
    [2, 401],
  ] as const)("answers a login code %s steps from the current one with %s", async (offset, expectedStatus) => {
    const harness = await makeHarness();
    const { secret } = await enrol(harness);
    advanceSteps(4);
    const response = await secondFactor(harness, await newChallenge(harness), { code: await totp(secret, offset) });
    expect(response.status).toBe(expectedStatus);
  });
});

describe("two-factor concurrent requests", () => {
  const expectSingleWinner = async (harness: Harness, responses: Response[]) => {
    const winners = responses.filter((response) => response.status === 200);
    expect(winners).toHaveLength(1);
    expect(winners[0].headers.get("set-cookie")).toContain("__Host-session=");
    expect(responses.filter((response) => response.headers.has("set-cookie"))).toHaveLength(1);
    expect(harness.rows("SELECT token_digest FROM user_sessions")).toHaveLength(1);
  };

  it.each([
    ["TOTP code", "one challenge"],
    ["TOTP code", "two challenges"],
    ["recovery code", "one challenge"],
    ["recovery code", "two challenges"],
  ] as const)("lets exactly one of two simultaneous logins with the same %s win on %s", async (kind, challenges) => {
    const harness = await makeHarness(generousLimits);
    const { secret, recoveryCodes } = await enrol(harness);
    advanceSteps();
    const first = await newChallenge(harness);
    const second = challenges === "one challenge" ? first : await newChallenge(harness);
    const factor = kind === "TOTP code" ? { code: await totp(secret) } : { recoveryCode: recoveryCodes[0] };
    harness.database.exec("DELETE FROM user_sessions");
    const responses = await Promise.all([secondFactor(harness, first, factor), secondFactor(harness, second, factor)]);
    await expectSingleWinner(harness, responses);
  });

  it("leaves exactly eight recovery codes after two simultaneous enrolment confirmations", async () => {
    const harness = await makeHarness(generousLimits);
    const { cookie, secret } = await startEnrolment(harness);
    const body = { code: await totp(secret) };
    const responses = await Promise.all([
      harness.call("/api/two-factor/enrollment/confirm", { cookie, body }),
      harness.call("/api/two-factor/enrollment/confirm", { cookie, body }),
    ]);
    expect(harness.rows("SELECT id FROM user_two_factor_recovery_codes WHERE used_at IS NULL")).toHaveLength(8);
    expect(responses.filter((response) => response.status === 200)).toHaveLength(1);
  });
});

describe("two-factor throttle cannot be bypassed", () => {
  const address = (index: number) => `198.51.100.${index + 1}`;

  it("lets at most the account maximum of simultaneous wrong passwords through", async () => {
    const harness = await makeHarness(accountLimitOnly);
    const responses = await Promise.all(
      Array.from({ length: 10 }, (_, index) => harness.call("/api/auth/login", { body: { email: ownerEmail, password: "wrong" }, ip: address(index) })),
    );
    const admitted = responses.filter((response) => response.status !== 429);
    expect(admitted.length).toBeGreaterThan(0);
    expect(admitted.length).toBeLessThanOrEqual(3);
    expect(admitted.every((response) => response.status === 401)).toBe(true);
  });

  it("lets at most the account maximum of simultaneous wrong codes through", async () => {
    const harness = await makeHarness(accountLimitOnly);
    const { secret } = await enrol(harness);
    advanceSteps();
    const challengeToken = await newChallenge(harness);
    const code = await wrongTotp(secret);
    const responses = await Promise.all(Array.from({ length: 10 }, (_, index) => secondFactor(harness, challengeToken, { code }, address(index))));
    const admitted = responses.filter((response) => response.status !== 429);
    expect(admitted.length).toBeGreaterThan(0);
    expect(admitted.length).toBeLessThanOrEqual(3);
    expect(admitted.every((response) => response.status === 401)).toBe(true);
  });

  it("accumulates wrong codes across repeated correct passwords of a two-factor user", async () => {
    const harness = await makeHarness(accountLimitOnly);
    const { secret } = await enrol(harness);
    advanceSteps();
    const code = await wrongTotp(secret);
    for (let round = 0; round < 3; round++) {
      const challengeToken = await newChallenge(harness, ownerEmail, address(round * 2));
      expect((await secondFactor(harness, challengeToken, { code }, address(round * 2 + 1))).status).toBe(401);
    }
    const locked = await passwordLogin(harness, ownerEmail, address(20));
    expect(locked.status).toBe(429);
    await expect(locked.json()).resolves.toEqual({ error: "too_many_attempts" });
  });

  it("counts wrong passwords from one address across different accounts and answers 429 at the address limit", async () => {
    const harness = await makeHarness({ LOGIN_THROTTLE_ACCOUNT_MAX_FAILURES: "100" });
    const sharedAddress = "203.0.113.7";
    for (const email of [ownerEmail, secondEmail, "third@example.test"]) {
      const response = await harness.call("/api/auth/login", { body: { email, password: "wrong" }, ip: sharedAddress });
      expect(response.status).toBe(401);
    }
    const blocked = await harness.call("/api/auth/login", { body: { email: "fourth@example.test", password: "wrong" }, ip: sharedAddress });
    expect(blocked.status).toBe(429);
    await expect(blocked.json()).resolves.toEqual({ error: "too_many_attempts" });
  });

  it("resets the account failure count after a full two-factor login", async () => {
    const harness = await makeHarness(accountLimitOnly);
    const { secret } = await enrol(harness);
    advanceSteps();
    const wrongCode = await wrongTotp(secret);
    const first = await newChallenge(harness, ownerEmail, address(0));
    for (const index of [1, 2]) expect((await secondFactor(harness, first, { code: wrongCode }, address(index))).status).toBe(401);
    expect((await secondFactor(harness, first, { code: await totp(secret) }, address(3))).status).toBe(200);
    const second = await newChallenge(harness, ownerEmail, address(4));
    for (const index of [5, 6, 7]) expect((await secondFactor(harness, second, { code: wrongCode }, address(index))).status).toBe(401);
    expect((await secondFactor(harness, second, { code: wrongCode }, address(8))).status).toBe(429);
  });
});

describe("two-factor status", () => {
  it("requires a session and follows the enrolment and recovery-code state", async () => {
    const harness = await makeHarness();
    await expectRefused(await status(harness, ""), 401, "unauthorized");
    const cookie = sessionCookie(await passwordLogin(harness));
    const disabled = { enabled: false, enabledAt: null, recoveryCodesRemaining: 0 };
    const before = await status(harness, cookie);
    expect(before.status).toBe(200);
    await expect(before.json()).resolves.toEqual(disabled);
    const enrollment = await harness.call("/api/two-factor/enrollment", { cookie });
    const { otpauthUri } = (await enrollment.json()) as { otpauthUri: string };
    const secret = decodeBase32(new URL(otpauthUri).searchParams.get("secret") ?? "");
    await expect((await status(harness, cookie)).json()).resolves.toEqual(disabled);
    const confirmed = await harness.call("/api/two-factor/enrollment/confirm", { cookie, body: { code: await totp(secret) } });
    const { recoveryCodes } = (await confirmed.json()) as { recoveryCodes: string[] };
    await expect((await status(harness, cookie)).json()).resolves.toEqual({ enabled: true, enabledAt: startedAt, recoveryCodesRemaining: 8 });
    expect((await secondFactor(harness, await newChallenge(harness), { recoveryCode: recoveryCodes[0] })).status).toBe(200);
    await expect((await status(harness, cookie)).json()).resolves.toEqual({ enabled: true, enabledAt: startedAt, recoveryCodesRemaining: 7 });
  });
});

describe("two-factor recovery-code regeneration", () => {
  it("replaces every recovery code, audits the action and returns no secret", async () => {
    const harness = await makeHarness(generousLimits);
    const { cookie, secret, secretBase32, recoveryCodes } = await enrol(harness);
    advanceSteps();
    const response = await regenerate(harness, cookie, { code: await totp(secret) });
    expect(response.status).toBe(200);
    const text = await response.text();
    expect(text).not.toContain(secretBase32);
    const body = JSON.parse(text) as { recoveryCodes: string[] };
    expect(Object.keys(body)).toEqual(["recoveryCodes"]);
    expect(body.recoveryCodes).toHaveLength(8);
    expect(body.recoveryCodes.every((code) => typeof code === "string" && !recoveryCodes.includes(code))).toBe(true);
    expect(new Set(body.recoveryCodes).size).toBe(8);
    expect(harness.rows("SELECT action FROM audit_events WHERE action='auth.two_factor.recovery_codes_regenerate'")).toHaveLength(1);
    const refusedChallenge = await newChallenge(harness);
    for (const recoveryCode of recoveryCodes) await expectRefused(await secondFactor(harness, refusedChallenge, { recoveryCode }), 401, "invalid_code");
    for (const recoveryCode of body.recoveryCodes) expect((await secondFactor(harness, await newChallenge(harness), { recoveryCode })).status).toBe(200);
  });

  it("requires a session", async () => {
    const harness = await makeHarness();
    const { cookie, secret } = await enrol(harness);
    advanceSteps();
    const code = await totp(secret);
    await expectRefused(await regenerate(harness, "", { code }), 401, "unauthorized");
    expect((await regenerate(harness, cookie, { code })).status).toBe(200);
  });

  it("answers two_factor_not_enabled for a user without two-factor", async () => {
    const harness = await makeHarness();
    const cookie = sessionCookie(await passwordLogin(harness));
    await expectRefused(await regenerate(harness, cookie, { code: "123456" }), 404, "two_factor_not_enabled");
  });

  it.each(["wrong code", "missing code", "enrolment code already used", "recovery code as code", "recovery code field"] as const)(
    "answers invalid_code for a %s and keeps the previous codes",
    async (kind) => {
      const harness = await makeHarness();
      const { cookie, secret, recoveryCodes } = await enrol(harness);
      const used = await totp(secret);
      if (kind !== "enrolment code already used") advanceSteps();
      const bodies = {
        "wrong code": { code: await wrongTotp(secret) },
        "missing code": {},
        "enrolment code already used": { code: used },
        "recovery code as code": { code: recoveryCodes[0] },
        "recovery code field": { recoveryCode: recoveryCodes[0] },
      };
      await expectRefused(await regenerate(harness, cookie, bodies[kind]), 401, "invalid_code");
      expect((await secondFactor(harness, await newChallenge(harness), { recoveryCode: recoveryCodes[0] })).status).toBe(200);
    },
  );

  it("counts wrong codes toward the login throttle and answers 429 with Retry-After", async () => {
    const harness = await makeHarness(accountLimitOnly);
    const { cookie, secret } = await enrol(harness);
    advanceSteps();
    const code = await wrongTotp(secret);
    for (let failure = 0; failure < 3; failure++) await expectRefused(await regenerate(harness, cookie, { code }), 401, "invalid_code");
    const locked = await regenerate(harness, cookie, { code: await totp(secret) });
    expect(locked.status).toBe(429);
    expect(locked.headers.get("retry-after")).toMatch(/^\d+$/);
    await expect(locked.json()).resolves.toEqual({ error: "too_many_attempts" });
    expect((await passwordLogin(harness)).status).toBe(429);
  });
});

describe("two-factor for every user", () => {
  it("lets a user who belongs to no tenant enrol, confirm, log in with the second factor and disable", async () => {
    const harness = await makeHarness();
    const adminEmail = "admin@example.test";
    harness.database
      .prepare("INSERT INTO users(id,tenant_id,email,password_hash,role,created_at) VALUES (?,?,?,?,?,?)")
      .run("user-admin", null, adminEmail, migratedTemplate().passwordHash, "SuperAdmin", startedAt);
    const { secret } = await enrol(harness, adminEmail);
    advanceSteps();
    const login = await secondFactor(harness, await newChallenge(harness, adminEmail), { code: await totp(secret) });
    expect(login.status).toBe(200);
    expect(login.headers.get("set-cookie")).toContain("__Host-session=");
    advanceSteps();
    const disabled = await harness.call("/api/two-factor/disable", {
      cookie: sessionCookie(login),
      body: { password: "password", code: await totp(secret) },
    });
    expect(disabled.status).toBe(200);
    expect(harness.rows("SELECT user_id FROM user_two_factors WHERE user_id='user-admin'")).toEqual([]);
  });
});

describe("two-factor routes with a JSON body of null", () => {
  it.each([
    ["/api/auth/login", "signed out"],
    ["/api/auth/login/two-factor", "signed out"],
    ["/api/two-factor/enrollment", "enabled"],
    ["/api/two-factor/enrollment/confirm", "pending"],
    ["/api/two-factor/disable", "enabled"],
    ["/api/two-factor/recovery-codes", "enabled"],
  ] as const)("answers %s with a 4xx JSON error for a %s user", async (path, state) => {
    const harness = await makeHarness();
    const cookie = state === "signed out" ? "" : (await (state === "pending" ? startEnrolment(harness) : enrol(harness))).cookie;
    const response = await app.request(path, { method: "POST", headers: { "content-type": "application/json", cookie }, body: "null" }, {
      DB: harness.db,
      ...settings,
    } as never);
    expect(response.status).toBeGreaterThanOrEqual(400);
    expect(response.status).toBeLessThan(500);
    await expect(response.json()).resolves.toEqual({ error: expect.any(String) });
  });
});
