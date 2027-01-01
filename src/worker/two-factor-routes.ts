import { Hono } from "hono";
import { WebCryptoPasswordHasher } from "../adapter/crypto/WebCryptoPasswordHasher";
import { WebCryptoRecoveryCodeCodec } from "../adapter/crypto/WebCryptoRecoveryCodeCodec";
import { WebCryptoSecretBox } from "../adapter/crypto/WebCryptoSecretBox";
import { computeTotpCode } from "../adapter/crypto/WebCryptoTotp";
import { WebCryptoTotpSecretGenerator } from "../adapter/crypto/WebCryptoTotpSecretGenerator";
import { WebCryptoUserSessionTokenCodec } from "../adapter/crypto/WebCryptoUserSessionTokenCodec";
import { D1AuditEventRepository } from "../adapter/d1/D1AuditEventRepository";
import { D1LoginThrottleRepository } from "../adapter/d1/D1LoginThrottleRepository";
import { D1OrganizationRepository } from "../adapter/d1/D1OrganizationRepository";
import { D1TwoFactorLoginChallengeRepository } from "../adapter/d1/D1TwoFactorLoginChallengeRepository";
import { D1UserRepository } from "../adapter/d1/D1UserRepository";
import { D1UserSessionRepository } from "../adapter/d1/D1UserSessionRepository";
import { D1UserTwoFactorRepository } from "../adapter/d1/D1UserTwoFactorRepository";
import { isTenantAuthEnabled } from "../domain/tenant/tenant-auth-flag";
import type { LoginThrottlePolicy } from "../domain/two-factor/login-throttle";
import { buildTotpUri } from "../domain/two-factor/totp-uri";
import { twoFactorDisable } from "../domain/usecase/two-factor-disable";
import { twoFactorEnrollmentConfirm } from "../domain/usecase/two-factor-enrollment-confirm";
import { twoFactorEnrollmentStart } from "../domain/usecase/two-factor-enrollment-start";
import { twoFactorLoginChallengeIssue } from "../domain/usecase/two-factor-login-challenge-issue";
import { twoFactorLoginVerify } from "../domain/usecase/two-factor-login-verify";
import { twoFactorRecoveryCodeRegenerate } from "../domain/usecase/two-factor-recovery-code-regenerate";
import { twoFactorStatusFind } from "../domain/usecase/two-factor-status-find";
import { userLoginWithThrottle } from "../domain/usecase/user-login-with-throttle";
import { resolveClientCompanyUserScope } from "../domain/user/client-company-user";
import type { User } from "../domain/user/user";
import { USER_SESSION_LIFETIME_SECONDS } from "../domain/user/user-session";
import { buildUserSessionSetCookie } from "./user-session-cookie";

export type TwoFactorEnv = {
  DB: D1Database;
  TENANT_AUTH_ENABLED?: string;
  TWO_FACTOR_SECRET_KEY?: string;
  TWO_FACTOR_ISSUER?: string;
  LOGIN_THROTTLE_ACCOUNT_MAX_FAILURES?: string;
  LOGIN_THROTTLE_IP_MAX_FAILURES?: string;
  LOGIN_THROTTLE_WINDOW_SECONDS?: string;
  LOGIN_THROTTLE_LOCK_SECONDS?: string;
};
type TwoFactorSettingName = Exclude<keyof TwoFactorEnv, "DB" | "TENANT_AUTH_ENABLED">;
type TwoFactorSettings = { issuer: string; secretBox: WebCryptoSecretBox; policy: LoginThrottlePolicy };

class TwoFactorSettingError extends Error {
  constructor(
    readonly code: "setting_missing" | "setting_invalid",
    readonly setting: TwoFactorSettingName,
  ) {
    super(`${code}:${setting}`);
  }
}

const jsonResponse = (body: unknown, status: number, headers?: Record<string, string>) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });
const errorResponse = (error: string, status: number) => jsonResponse({ error }, status);
const now = () => new Date().toISOString();

const readSetting = (env: TwoFactorEnv, name: TwoFactorSettingName): string => {
  const value = env[name];
  if (typeof value !== "string") throw new TwoFactorSettingError("setting_missing", name);
  if (value.length === 0) throw new TwoFactorSettingError("setting_invalid", name);
  return value;
};
const readPositiveInteger = (env: TwoFactorEnv, name: TwoFactorSettingName): number => {
  const value = Number(readSetting(env, name));
  if (!Number.isInteger(value) || value <= 0) throw new TwoFactorSettingError("setting_invalid", name);
  return value;
};
const readLoginThrottlePolicy = (env: TwoFactorEnv): LoginThrottlePolicy => ({
  accountMaxFailures: readPositiveInteger(env, "LOGIN_THROTTLE_ACCOUNT_MAX_FAILURES"),
  ipMaxFailures: readPositiveInteger(env, "LOGIN_THROTTLE_IP_MAX_FAILURES"),
  windowSeconds: readPositiveInteger(env, "LOGIN_THROTTLE_WINDOW_SECONDS"),
  lockSeconds: readPositiveInteger(env, "LOGIN_THROTTLE_LOCK_SECONDS"),
});
const readSettings = async (env: TwoFactorEnv): Promise<TwoFactorSettings> => {
  const key = readSetting(env, "TWO_FACTOR_SECRET_KEY");
  const issuer = readSetting(env, "TWO_FACTOR_ISSUER");
  const policy = readLoginThrottlePolicy(env);
  try {
    return { issuer, policy, secretBox: await WebCryptoSecretBox.fromBase64Key(key) };
  } catch (error) {
    console.error("setting_invalid", { setting: "TWO_FACTOR_SECRET_KEY" }, error);
    throw new TwoFactorSettingError("setting_invalid", "TWO_FACTOR_SECRET_KEY");
  }
};
const orErrorResponse = async <T>(read: () => T | Promise<T>): Promise<T | Response> => {
  try {
    return await read();
  } catch (error) {
    if (!(error instanceof TwoFactorSettingError)) throw error;
    console.error(error.message);
    return jsonResponse({ error: error.code, setting: error.setting }, 500);
  }
};
const settingsOrErrorResponse = (env: TwoFactorEnv) => orErrorResponse(() => readSettings(env));
const loginThrottlePolicyOrErrorResponse = (env: TwoFactorEnv) => orErrorResponse(() => readLoginThrottlePolicy(env));

const readJsonObject = async (request: Request): Promise<Record<string, unknown>> => {
  try {
    const body: unknown = await request.json();
    return typeof body === "object" && body !== null ? (body as Record<string, unknown>) : {};
  } catch {
    return {};
  }
};
const stringOrNull = (value: unknown) => (typeof value === "string" ? value : null);
const clientIp = (request: Request) => {
  const cloudflareIp = request.headers.get("cf-connecting-ip");
  if (cloudflareIp) return `cf:${cloudflareIp}`;
  const forwardedIp = request.headers.get("x-forwarded-for")?.split(",")[0].trim();
  if (forwardedIp) return `forwarded:${forwardedIp}`;
  return "unknown";
};

const throttlePorts = (env: TwoFactorEnv) => ({
  loginThrottleRepository: new D1LoginThrottleRepository(env.DB),
  auditEventRepository: new D1AuditEventRepository(env.DB),
});
const codePorts = (env: TwoFactorEnv, settings: TwoFactorSettings) => ({
  userTwoFactorRepository: new D1UserTwoFactorRepository(env.DB),
  secretBox: settings.secretBox,
  computeCode: computeTotpCode,
});

const failureResponse = (
  result:
    | { outcome: "too_many_attempts"; retryAfterSeconds: number }
    | { outcome: "invalid_challenge" | "invalid_code" | "invalid_credentials" | "not_enabled" | "not_pending" | "secret_unreadable" },
) => {
  switch (result.outcome) {
    case "too_many_attempts":
      return jsonResponse({ error: "too_many_attempts" }, 429, { "Retry-After": String(result.retryAfterSeconds) });
    case "secret_unreadable":
      return errorResponse("two_factor_secret_unreadable", 500);
    case "not_enabled":
      return errorResponse("two_factor_not_enabled", 404);
    case "not_pending":
      return errorResponse("two_factor_not_pending", 404);
    default:
      return errorResponse(result.outcome, 401);
  }
};

const authenticatedResponse = async (db: D1Database, user: User, token: string) => {
  const kind =
    user.role !== "Owner" &&
    user.role !== "SuperAdmin" &&
    resolveClientCompanyUserScope(await new D1OrganizationRepository(db).listMembershipsForUser(user.id)).kind === "client"
      ? "client"
      : "office";
  return jsonResponse({ user: { id: user.id, tenantId: user.tenantId, email: user.email, role: user.role, kind } }, 200, {
    "Set-Cookie": buildUserSessionSetCookie(token, USER_SESSION_LIFETIME_SECONDS),
  });
};

export const twoFactorLogin = async (context: { env: TwoFactorEnv; req: { raw: Request } }) => {
  const input = await readJsonObject(context.req.raw);
  if (typeof input.email !== "string" || typeof input.password !== "string") return errorResponse("invalid_request", 400);
  const policy = await loginThrottlePolicyOrErrorResponse(context.env);
  if (policy instanceof Response) return policy;
  const sessionTokenCodec = new WebCryptoUserSessionTokenCodec();
  const userTwoFactorRepository = new D1UserTwoFactorRepository(context.env.DB);
  const challengeRepository = new D1TwoFactorLoginChallengeRepository(context.env.DB);
  const result = await userLoginWithThrottle({ email: input.email, password: input.password, clientIp: clientIp(context.req.raw), timestamp: now() }, policy, {
    ...throttlePorts(context.env),
    userRepository: new D1UserRepository(context.env.DB),
    sessionRepository: new D1UserSessionRepository(context.env.DB),
    passwordHasher: new WebCryptoPasswordHasher(),
    sessionTokenCodec,
    issueTwoFactorLoginChallenge: (user, timestamp) =>
      twoFactorLoginChallengeIssue({ userId: user.id, timestamp }, { userTwoFactorRepository, challengeRepository, tokenCodec: sessionTokenCodec }),
  });
  switch (result.outcome) {
    case "authenticated":
      return authenticatedResponse(context.env.DB, result.user, result.token);
    case "two_factor_required":
      return jsonResponse({ twoFactorRequired: true, challengeToken: result.challengeToken }, 200);
    case "audit_write_failed":
      return errorResponse("audit_write_failed", 500);
    default:
      return failureResponse(result);
  }
};

export const twoFactorRoutes = new Hono<{ Bindings: TwoFactorEnv; Variables: { user: User | null } }>();

twoFactorRoutes.get("/api/two-factor", async (c) => {
  if (!isTenantAuthEnabled(c.env)) return errorResponse("not_found", 404);
  const user = c.get("user");
  if (!user) return errorResponse("unauthorized", 401);
  return jsonResponse(await twoFactorStatusFind(user.id, new D1UserTwoFactorRepository(c.env.DB)), 200);
});

twoFactorRoutes.post("/api/two-factor/enrollment", async (c) => {
  if (!isTenantAuthEnabled(c.env)) return errorResponse("not_found", 404);
  const user = c.get("user");
  if (!user) return errorResponse("unauthorized", 401);
  const settings = await settingsOrErrorResponse(c.env);
  if (settings instanceof Response) return settings;
  const result = await twoFactorEnrollmentStart(
    { user, timestamp: now() },
    {
      userTwoFactorRepository: new D1UserTwoFactorRepository(c.env.DB),
      secretBox: settings.secretBox,
      secretGenerator: new WebCryptoTotpSecretGenerator(),
    },
  );
  if (result.outcome === "already_enabled") return errorResponse("two_factor_already_enabled", 409);
  return jsonResponse({ otpauthUri: buildTotpUri({ issuer: settings.issuer, accountName: user.email, secretBase32: result.secretBase32 }) }, 201);
});

twoFactorRoutes.post("/api/two-factor/enrollment/confirm", async (c) => {
  if (!isTenantAuthEnabled(c.env)) return errorResponse("not_found", 404);
  const user = c.get("user");
  if (!user) return errorResponse("unauthorized", 401);
  const settings = await settingsOrErrorResponse(c.env);
  if (settings instanceof Response) return settings;
  const input = await readJsonObject(c.req.raw);
  const result = await twoFactorEnrollmentConfirm(
    { user, code: stringOrNull(input.code), timestamp: now() },
    {
      ...codePorts(c.env, settings),
      recoveryCodeCodec: new WebCryptoRecoveryCodeCodec(),
      auditEventRepository: new D1AuditEventRepository(c.env.DB),
    },
  );
  if (result.outcome !== "confirmed") return failureResponse({ outcome: result.outcome });
  return jsonResponse({ recoveryCodes: result.recoveryCodes }, 200);
});

twoFactorRoutes.post("/api/auth/login/two-factor", async (c) => {
  if (!isTenantAuthEnabled(c.env)) return errorResponse("not_found", 404);
  const settings = await settingsOrErrorResponse(c.env);
  if (settings instanceof Response) return settings;
  const input = await readJsonObject(c.req.raw);
  if (typeof input.challengeToken !== "string") return errorResponse("invalid_challenge", 401);
  const result = await twoFactorLoginVerify(
    {
      challengeToken: input.challengeToken,
      code: stringOrNull(input.code),
      recoveryCode: stringOrNull(input.recoveryCode),
      clientIp: clientIp(c.req.raw),
      timestamp: now(),
    },
    settings.policy,
    {
      ...codePorts(c.env, settings),
      ...throttlePorts(c.env),
      userRepository: new D1UserRepository(c.env.DB),
      challengeRepository: new D1TwoFactorLoginChallengeRepository(c.env.DB),
      sessionRepository: new D1UserSessionRepository(c.env.DB),
      sessionTokenCodec: new WebCryptoUserSessionTokenCodec(),
      recoveryCodeCodec: new WebCryptoRecoveryCodeCodec(),
    },
  );
  if (result.outcome !== "authenticated") return failureResponse(result);
  return authenticatedResponse(c.env.DB, result.user, result.token);
});

twoFactorRoutes.post("/api/two-factor/disable", async (c) => {
  if (!isTenantAuthEnabled(c.env)) return errorResponse("not_found", 404);
  const user = c.get("user");
  if (!user) return errorResponse("unauthorized", 401);
  const settings = await settingsOrErrorResponse(c.env);
  if (settings instanceof Response) return settings;
  const input = await readJsonObject(c.req.raw);
  const result = await twoFactorDisable(
    { user, password: stringOrNull(input.password) ?? "", code: stringOrNull(input.code), clientIp: clientIp(c.req.raw), timestamp: now() },
    settings.policy,
    {
      ...codePorts(c.env, settings),
      ...throttlePorts(c.env),
      userRepository: new D1UserRepository(c.env.DB),
      passwordHasher: new WebCryptoPasswordHasher(),
    },
  );
  if (result.outcome !== "disabled") return failureResponse(result);
  return jsonResponse({}, 200);
});

twoFactorRoutes.post("/api/two-factor/recovery-codes", async (c) => {
  if (!isTenantAuthEnabled(c.env)) return errorResponse("not_found", 404);
  const user = c.get("user");
  if (!user) return errorResponse("unauthorized", 401);
  const settings = await settingsOrErrorResponse(c.env);
  if (settings instanceof Response) return settings;
  const input = await readJsonObject(c.req.raw);
  const result = await twoFactorRecoveryCodeRegenerate(
    { user, code: stringOrNull(input.code), clientIp: clientIp(c.req.raw), timestamp: now() },
    settings.policy,
    { ...codePorts(c.env, settings), ...throttlePorts(c.env), recoveryCodeCodec: new WebCryptoRecoveryCodeCodec() },
  );
  if (result.outcome !== "regenerated") return failureResponse(result);
  return jsonResponse({ recoveryCodes: result.recoveryCodes }, 200);
});
