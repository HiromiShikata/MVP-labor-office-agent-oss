export const USER_ROLES = ["SuperAdmin", "Owner"] as const;
export type UserRole = (typeof USER_ROLES)[number];
export type User = { id: string; tenantId: string | null; name?: string | null; email: string; role: UserRole | null; createdAt: string };
