export const PERMISSION_SCOPES = [
  "consultation",
  "procedure",
  "grant",
  "client",
  "user-and-role",
  "subscription-and-billing",
  "audit-log-view",
  "organization",
] as const;
export type PermissionScope = (typeof PERMISSION_SCOPES)[number];
export const isPermissionScope = (value: string): value is PermissionScope => (PERMISSION_SCOPES as readonly string[]).includes(value);
