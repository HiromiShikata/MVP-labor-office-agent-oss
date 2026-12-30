export const SSO_PROVIDERS = ["google", "microsoft"] as const;
export type SsoProvider = (typeof SSO_PROVIDERS)[number];
export type TenantSsoConnection = {
  tenantId: string;
  provider: SsoProvider;
  clientId: string;
  microsoftTenantId: string | null;
  allowedEmailDomain: string;
  updatedAt: string;
};
export function ssoIssuer(connection: { provider: SsoProvider; microsoftTenantId: string | null }): string {
  if (connection.provider === "google") return "https://accounts.google.com";
  if (connection.microsoftTenantId === null) throw new Error("Microsoft tenant id is required");
  return `https://login.microsoftonline.com/${connection.microsoftTenantId}/v2.0`;
}
