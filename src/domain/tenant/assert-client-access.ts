export type Principal = { role: string; clientId: string | null };
export function checkClientAccess(principal: Principal, target: { clientId: string }): "allowed" | "denied" {
  return principal.role === "office" || principal.clientId === target.clientId ? "allowed" : "denied";
}
