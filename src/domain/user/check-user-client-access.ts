import type { User } from "./user";
export function checkUserClientAccess(input: {
  user: User;
  clientTenantId: string | null;
  viewableClientIds: readonly string[];
  clientId: string;
}): "allowed" | "denied" {
  if (input.user.role === "SuperAdmin") return "allowed";
  if (input.clientTenantId === null || input.clientTenantId !== input.user.tenantId) return "denied";
  return input.user.role === "Owner" || input.viewableClientIds.includes(input.clientId) ? "allowed" : "denied";
}
