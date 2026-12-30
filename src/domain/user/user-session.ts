export const USER_SESSION_LIFETIME_SECONDS = 604800;
export type UserSession = { tokenDigest: string; userId: string; createdAt: string; expiresAt: string };
