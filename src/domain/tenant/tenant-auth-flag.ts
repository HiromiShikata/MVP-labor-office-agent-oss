export function isTenantAuthEnabled(environment: { TENANT_AUTH_ENABLED?: string }): boolean {
  return environment.TENANT_AUTH_ENABLED === "true";
}
