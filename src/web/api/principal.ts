import { fetchJson } from "./api-client";
export type AuthenticatedPrincipal = { role: "office" | "client" | "Owner" | "SuperAdmin" | null; clientId?: string | null };
export async function fetchPrincipal(): Promise<AuthenticatedPrincipal> {
  return fetchJson<AuthenticatedPrincipal>("/api/me");
}
