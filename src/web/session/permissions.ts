import { createContext, useContext } from "react";
import type { RoleOperation, RoleOperationVisibility } from "../../domain/role/role-operation";
import type { NavigationPrincipal } from "../navigation/navigation";

export const SessionContext = createContext<NavigationPrincipal | null>(null);

export function can(principal: NavigationPrincipal | null, operation: RoleOperation, visibility: RoleOperationVisibility = "viewable-organizations"): boolean {
  if (principal === null) return true;
  if (principal.role === "SuperAdmin") return false;
  if (principal.role === "Owner") return true;
  return principal.operations.some((grant) => grant.operation === operation && (grant.visibility === "tenant" || grant.visibility === visibility));
}

export function useSession(): NavigationPrincipal | null {
  return useContext(SessionContext);
}
