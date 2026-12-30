import type { User } from "../user/user";
export function checkTenantClientAccess(user: User, clientTenantId: string | null): "allowed" | "denied" {
  return user.role === "SuperAdmin" || (clientTenantId !== null && clientTenantId === user.tenantId) ? "allowed" : "denied";
}
