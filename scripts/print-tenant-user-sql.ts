import { WebCryptoPasswordHasher } from "../src/adapter/crypto/WebCryptoPasswordHasher";
import { buildTenantUserInsertSql } from "../src/domain/usecase/build-tenant-user-insert-sql";

const value = (name: string) => {
  const index = process.argv.indexOf(name);
  return index >= 0 ? (process.argv[index + 1] ?? "") : "";
};
const password = process.env.TENANT_USER_PASSWORD ?? "";
const result = await buildTenantUserInsertSql(
  {
    tenantId: value("--tenant-id"),
    tenantName: value("--tenant-name"),
    email: value("--email"),
    password,
    role: value("--role") as "Owner" | "SuperAdmin",
    timestamp: new Date().toISOString(),
    userId: crypto.randomUUID(),
  },
  { passwordHasher: new WebCryptoPasswordHasher() },
);
if (result.outcome !== "built") {
  console.error(result.outcome);
  process.exitCode = 1;
} else for (const statement of result.statements) console.log(`${statement};`);
