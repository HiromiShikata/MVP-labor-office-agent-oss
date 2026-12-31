import { parseEmailAddress } from "../user/email-address";
import { checkPasswordPolicy } from "../user/password-policy";
import type { UserRole } from "../user/user";
import type { PasswordHasher } from "./adapter-interface/password-hasher";
export type TenantUserInsertInput = {
  tenantId: string;
  tenantName: string;
  email: string;
  password: string;
  role: UserRole;
  timestamp: string;
  userId: string;
};
export type BuildTenantUserInsertSqlResult =
  | { outcome: "built"; statements: string[] }
  | { outcome: "invalid_email" }
  | { outcome: "password_too_short" }
  | { outcome: "password_too_long" }
  | { outcome: "owner_requires_tenant" };
const quote = (value: string) => `'${value.replaceAll("'", "''")}'`;
export async function buildTenantUserInsertSql(
  input: TenantUserInsertInput,
  ports: { passwordHasher: PasswordHasher },
): Promise<BuildTenantUserInsertSqlResult> {
  const email = parseEmailAddress(input.email);
  if (email.outcome === "invalid") return { outcome: "invalid_email" };
  const password = checkPasswordPolicy(input.password);
  if (password.outcome === "too_short") return { outcome: "password_too_short" };
  if (password.outcome === "too_long") return { outcome: "password_too_long" };
  if (input.role === "Owner" && !input.tenantId) return { outcome: "owner_requires_tenant" };
  const hash = await ports.passwordHasher.hash(input.password);
  const hashSql = `CAST(X'${Array.from(new TextEncoder().encode(hash), (byte) => byte.toString(16).padStart(2, "0")).join("")}' AS TEXT)`;
  const user = `INSERT INTO users(id,tenant_id,email,password_hash,role,created_at) VALUES (${quote(input.userId)},${input.role === "SuperAdmin" ? "NULL" : quote(input.tenantId)},${quote(email.email)},${hashSql},${quote(input.role)},${quote(input.timestamp)})`;
  return {
    outcome: "built",
    statements:
      input.role === "SuperAdmin"
        ? [user]
        : [`INSERT INTO tenants(id,name,created_at) VALUES (${quote(input.tenantId)},${quote(input.tenantName)},${quote(input.timestamp)})`, user],
  };
}
