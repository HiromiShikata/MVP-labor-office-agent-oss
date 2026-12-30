import { webcrypto } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import type { TestProject } from "vitest/node";
import { WebCryptoPasswordHasher } from "./adapter/crypto/WebCryptoPasswordHasher";

declare module "vitest" {
  export interface ProvidedContext {
    migratedDatabaseImages: { all: string; beforeMigration0012: string; beforeMigration0013: string; beforeMigration0040: string };
    passwordHash: string;
  }
}

type SqliteDatabase = {
  exec(sql: string): void;
  serialize(): Uint8Array;
  close(): void;
};

const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as { DatabaseSync: new (path: string) => SqliteDatabase };
const migrations = fileURLToPath(new URL("../migrations", import.meta.url));
const migrationNames = readdirSync(migrations)
  .filter((name) => name.endsWith(".sql"))
  .sort();

const migratedImageBefore = (beforeMigration: string | null, foreignKeys: boolean) => {
  const database = new DatabaseSync(":memory:");
  if (foreignKeys) database.exec("PRAGMA foreign_keys = ON");
  for (const name of migrationNames) {
    if (beforeMigration !== null && name >= beforeMigration) break;
    database.exec(readFileSync(`${migrations}/${name}`, "utf8"));
  }
  const image = Buffer.from(database.serialize()).toString("base64");
  database.close();
  return image;
};

export default async function setup(project: TestProject) {
  Object.defineProperty(globalThis, "crypto", { value: webcrypto, configurable: true });
  project.provide("migratedDatabaseImages", {
    all: migratedImageBefore(null, false),
    beforeMigration0012: migratedImageBefore("0012_tenant_user_auth.sql", false),
    beforeMigration0013: migratedImageBefore("0013_tenant_roles_audit.sql", true),
    beforeMigration0040: migratedImageBefore("0040_law_locator_branch_article.sql", false),
  });
  project.provide("passwordHash", await new WebCryptoPasswordHasher().hash("password"));
}
