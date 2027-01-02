import { webcrypto } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { WebCryptoPasswordHasher } from "../../adapter/crypto/WebCryptoPasswordHasher";
import app from "../../worker/index";
import { SessionContext } from "../session/permissions";
import { ConsultationDetailPage } from "./consultation-detail";

type Sqlite = {
  exec(sql: string): void;
  serialize(): Uint8Array;
  deserialize(image: Uint8Array): void;
  prepare(sql: string): { get(...values: unknown[]): unknown; all(...values: unknown[]): unknown[]; run(...values: unknown[]): unknown };
};

afterEach(() => {
  vi.unstubAllGlobals();
});

const now = "2026-12-27T00:00:00.000Z";

let image: Uint8Array;
let passwordHash: string;

const openDatabase = () => {
  const { DatabaseSync } = createRequire(join(process.cwd(), "package.json"))("node:sqlite") as { DatabaseSync: new (path: string) => Sqlite };
  return new DatabaseSync(":memory:");
};

beforeAll(async () => {
  if (!globalThis.crypto?.subtle) Object.defineProperty(globalThis, "crypto", { value: webcrypto, configurable: true });
  const database = openDatabase();
  const migrations = join(process.cwd(), "migrations");
  for (const name of readdirSync(migrations)
    .filter((file) => file.endsWith(".sql"))
    .sort())
    database.exec(readFileSync(join(migrations, name), "utf8"));
  image = database.serialize();
  passwordHash = await new WebCryptoPasswordHasher().hash("password");
});

async function seed() {
  const database = openDatabase();
  database.deserialize(image);
  const run = (sql: string, ...values: unknown[]) => database.prepare(sql).run(...values);
  run("INSERT INTO tenants(id,name,created_at) VALUES (?,?,?)", "tenant-a", "Tenant A", now);
  run(
    "INSERT INTO users(id,tenant_id,email,password_hash,role,created_at) VALUES (?,?,?,?,?,?)",
    "owner-a",
    "tenant-a",
    "owner@example.com",
    passwordHash,
    "Owner",
    now,
  );
  run(
    "INSERT INTO clients(id,name,prefecture,municipality,industry,employee_band,created_at,tenant_id) VALUES (?,?,?,?,?,?,?,?)",
    "client-a",
    "Alpha",
    "p",
    "m",
    "i",
    "e",
    now,
    "tenant-a",
  );
  run(
    "INSERT INTO consultations(id,client_id,subject,status,created_at,updated_at,disposition,reasons_json) VALUES (?,?,?,?,?,?,?,?)",
    "c1",
    "client-a",
    "leave policy",
    "needs_review",
    now,
    now,
    "needs_review",
    "[]",
  );
  run(
    "INSERT INTO answers(id,consultation_id,body,confidence,disposition,approved_by,created_at) VALUES(?,?,?,?,?,?,?)",
    "a1",
    "c1",
    "answer body",
    0.9,
    "needs_review",
    null,
    now,
  );
  const db = {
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
        async run() {
          return database.prepare(sql).run(...values);
        },
        async all() {
          return { results: database.prepare(sql).all(...values) };
        },
      };
      return statement;
    },
    async batch(statements: Array<{ run(): Promise<unknown> }>) {
      for (const statement of statements) await statement.run();
      return [];
    },
  };
  const env = { DB: db, TENANT_AUTH_ENABLED: "true", CREDENTIAL_ATTEMPT_LIMIT: "disabled" } as never;
  const login = await app.request(
    "/api/auth/login",
    { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: "owner@example.com", password: "password" }) },
    env,
  );
  expect(login.status).toBe(200);
  const cookie = login.headers.get("set-cookie")?.split(";", 1)[0] ?? "";
  const status = () => (database.prepare("SELECT status FROM consultations WHERE id='c1'").get() as { status: string }).status;
  return { env, cookie, status };
}

describe("approving a consultation against the real Worker under tenant auth", () => {
  it.each([
    ["the signed-in Owner", true, "replied"],
    ["a request without a session", false, "needs_review"],
  ])("for %s", async (_name, signedIn, expected) => {
    const { env, cookie, status } = await seed();
    const approvals: number[] = [];
    let session = cookie;
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      headers.set("cookie", session);
      const response = await app.request(String(input), { ...init, headers }, env);
      if (String(input).includes("/approve")) approvals.push(response.status);
      return response;
    });
    window.history.replaceState({}, "", "/admin/consultations/c1?clientId=client-a");
    render(
      <SessionContext.Provider value={{ role: "Owner", operations: [] }}>
        <ConsultationDetailPage />
      </SessionContext.Provider>,
    );
    const approve = await screen.findByText("承認して返信");
    if (!signedIn) session = "";
    fireEvent.click(approve);
    await waitFor(() => expect(approvals).toHaveLength(1));
    expect(status()).toBe(expected);
    if (signedIn) {
      expect(approvals).toEqual([200]);
      await waitFor(() => expect(screen.queryByText("承認して返信")).toBeNull());
    } else {
      expect(await screen.findByText("承認できません")).toBeTruthy();
    }
  });
});
