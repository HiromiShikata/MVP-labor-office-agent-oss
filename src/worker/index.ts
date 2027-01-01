import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { ConsoleUnexpectedSubscriptionNotifier } from "../adapter/console/ConsoleUnexpectedSubscriptionNotifier";
import { WebCryptoPasswordHasher } from "../adapter/crypto/WebCryptoPasswordHasher";
import { WebCryptoSecretBox } from "../adapter/crypto/WebCryptoSecretBox";
import { WebCryptoSsoLoginSecretGenerator } from "../adapter/crypto/WebCryptoSsoLoginSecretGenerator";
import { WebCryptoStripeSignatureVerifier } from "../adapter/crypto/WebCryptoStripeSignatureVerifier";
import { D1AuditEventRepository } from "../adapter/d1/D1AuditEventRepository";
import { D1ClientRepository } from "../adapter/d1/D1ClientRepository";
import { D1OperatorErrorEventRepository } from "../adapter/d1/D1OperatorErrorEventRepository";
import { D1OrganizationRepository } from "../adapter/d1/D1OrganizationRepository";
import { D1RoleRepository } from "../adapter/d1/D1RoleRepository";
import { D1StripeCheckoutAttemptRepository } from "../adapter/d1/D1StripeCheckoutAttemptRepository";
import { D1StripeSubscriptionEventStore } from "../adapter/d1/D1StripeSubscriptionEventStore";
import { D1StripeWebhookEventRepository } from "../adapter/d1/D1StripeWebhookEventRepository";
import { D1SubscriptionRepository } from "../adapter/d1/D1SubscriptionRepository";
import { D1TenantContractRepository } from "../adapter/d1/D1TenantContractRepository";
import { D1TenantDataRepository } from "../adapter/d1/D1TenantDataRepository";
import { D1TenantSsoConnectionRepository } from "../adapter/d1/D1TenantSsoConnectionRepository";
import { D1TenantSsoLoginAttemptRepository } from "../adapter/d1/D1TenantSsoLoginAttemptRepository";
import { D1TermsConsentRepository } from "../adapter/d1/D1TermsConsentRepository";
import { D1TermsVersionRepository } from "../adapter/d1/D1TermsVersionRepository";
import { D1UserClientRepository } from "../adapter/d1/D1UserClientRepository";
import { FetchOidcClient } from "../adapter/oidc/FetchOidcClient";
import { createSesMailSenderFromEnv } from "../adapter/ses/createSesMailSenderFromEnv";
import { FetchStripeClient } from "../adapter/stripe/FetchStripeClient";
import type { OperatorErrorNotificationDeps } from "../domain/error-notification/operator-error-notification-deps";
import { recordHttpErrorEvent } from "../domain/error-notification/record-http-error-event";
import { runScheduledWithOperatorNotice } from "../domain/error-notification/run-scheduled-with-operator-notice";
import { sendDailyOperatorDigest } from "../domain/error-notification/send-daily-operator-digest";
import { MailConfigurationError } from "../domain/mail/mail-sender";
import { checkPermissionScope } from "../domain/role/check-permission-scope";
import { checkPermissionScopes } from "../domain/role/check-permission-scopes";
import { checkRoleOperation } from "../domain/role/check-role-operation";
import { isPermissionScope, type PermissionScope } from "../domain/role/permission-scope";
import { isRoleOperation, isRoleOperationVisibility, ROLE_OPERATION_LEGACY_SCOPES, type RoleOperationGrant } from "../domain/role/role-operation";
import { isTenantAuthEnabled } from "../domain/tenant/tenant-auth-flag";
import { listAuditEvents } from "../domain/usecase/audit-event-list";
import { recordAuditEvent } from "../domain/usecase/audit-event-record";
import { evalConclusionJudge } from "../domain/usecase/eval-conclusion-judge";
import { createRole } from "../domain/usecase/role-create";
import { deleteRole } from "../domain/usecase/role-delete";
import { listRoles } from "../domain/usecase/role-list";
import { updateRole } from "../domain/usecase/role-update";
import { completeSsoLogin } from "../domain/usecase/sso-login-complete";
import { startSsoLogin } from "../domain/usecase/sso-login-start";
import { sweepDeletableTenantData } from "../domain/usecase/tenant-data-deletion-sweep";
import { exportTenantDataForRetention } from "../domain/usecase/tenant-data-export";
import { findTenantSsoConnection } from "../domain/usecase/tenant-sso-connection-find";
import { saveTenantSsoConnection } from "../domain/usecase/tenant-sso-connection-save";
import { replaceUserClients } from "../domain/usecase/user-clients-replace";
import { listUsers } from "../domain/usecase/user-list";
import { userLogin } from "../domain/usecase/user-login";
import { userLogout } from "../domain/usecase/user-logout";
import { replaceUserRoles } from "../domain/usecase/user-roles-replace";
import { userSessionResolve } from "../domain/usecase/user-session-resolve";
import { checkUserClientAccess } from "../domain/user/check-user-client-access";
import { type ClientCompanyUserScope, resolveClientCompanyUserScope } from "../domain/user/client-company-user";
import { isClientCompanyUserRouteAllowed } from "../domain/user/client-company-user-routes";
import type { User } from "../domain/user/user";
import { clientImportHandler } from "./client-import-handler";
import { credentialAttemptRejection, type RateLimitBinding } from "./credential-attempt-limit";
import { operatorErrorRouteKind } from "./operator-error-route-kind";
import { organizationCreateHandler, organizationFindHandler, organizationListHandler, organizationUpdateHandler } from "./organization-handlers";
import { organizationImportHandler } from "./organization-import-handler";
import { requestBodySizeRejection } from "./request-body-limit";
import {
  currentUser,
  type Env,
  id,
  jsonError,
  notice,
  now,
  principal,
  readJson,
  routeRequirements,
  userRepository,
  userSessionRepository,
  userSessionTokenCodec,
  viewableOrganizationClientIds,
  type WorkerApp,
  type WorkerContext,
} from "./route-helpers";
import { registerAgentRunRoutes } from "./routes/agent-run-routes";
import { registerAiUsageRoutes } from "./routes/ai-usage-routes";
import { registerClientRoutes } from "./routes/client-routes";
import { registerConsentRoutes } from "./routes/consent-routes";
import { registerConsultationRoutes } from "./routes/consultation-routes";
import { registerEmployeeRoutes } from "./routes/employee-routes";
import { registerEvidenceRoutes } from "./routes/evidence-routes";
import { registerGrantRoutes } from "./routes/grant-routes";
import { registerMeRoutes } from "./routes/me-routes";
import { registerProcedureRoutes } from "./routes/procedure-routes";
import { type StripeBillingDeps, stripeBillingRoutes } from "./stripe-billing-routes";

import { tenantCreateHandler, tenantListHandler } from "./tenant-handlers";
import { tenantSettingsGetHandler, tenantSettingsUpdateHandler } from "./tenant-settings-handler";
import { tenantSubscriptionDenial } from "./tenant-subscription-gate";
import { termsRoutes } from "./terms-routes";
import { userCreateHandler } from "./user-create-handler";
import { userImportHandler } from "./user-import-handler";
import { userOrganizationMembershipHandler, userOrganizationViewHandler } from "./user-organization-handlers";
import { buildUserSessionClearCookie, buildUserSessionSetCookie, readUserSessionCookie } from "./user-session-cookie";

const routePattern = (method: string, path: string) => {
  if (path === "/api/clients/import") return `${method} ${path}`;
  if (path === "/api/organizations/import") return `${method} ${path}`;
  if (/^\/api\/organizations\/[^/]+$/.test(path)) return `${method} /api/organizations/:id`;
  if (/^\/api\/users\/[^/]+\/organizations$/.test(path)) return `${method} /api/users/:id/organizations`;
  if (/^\/api\/users\/[^/]+\/organization-views$/.test(path)) return `${method} /api/users/:id/organization-views`;
  if (/^\/api\/roles\/[^/]+$/.test(path)) return `${method} /api/roles/:id`;
  if (/^\/api\/users\/[^/]+\/roles$/.test(path)) return `${method} /api/users/:id/roles`;
  if (/^\/api\/users\/[^/]+\/clients$/.test(path)) return `${method} /api/users/:id/clients`;
  if (/^\/api\/consultations\/[^/]+$/.test(path)) return `${method} /api/consultations/:id`;
  if (/^\/api\/consultations\/[^/]+\/approve$/.test(path)) return `${method} /api/consultations/:id/approve`;
  if (/^\/api\/consultations\/[^/]+\/review-request$/.test(path)) return `${method} /api/consultations/:id/review-request`;
  if (/^\/api\/procedures\/[^/]+\/draft$/.test(path)) return `${method} /api/procedures/:id/draft`;
  if (/^\/api\/clients\/[^/]+$/.test(path)) return `${method} /api/clients/:id`;
  return `${method} ${path}`;
};

const app: WorkerApp = new Hono<WorkerContext>();
const operatorErrorNotificationDeps = (environment: Env): OperatorErrorNotificationDeps => ({
  enabled: isTenantAuthEnabled(environment),
  eventRepository: new D1OperatorErrorEventRepository(environment.DB),
  loadMailConfig: () => {
    if (!environment.OPERATOR_NOTIFICATION_ADDRESS) {
      throw new MailConfigurationError("Missing mail configuration: OPERATOR_NOTIFICATION_ADDRESS");
    }
    return { sender: createSesMailSenderFromEnv(environment), operatorAddress: environment.OPERATOR_NOTIFICATION_ADDRESS };
  },
  now: () => new Date(),
  newId: id,
});
app.onError(async (error, c) => {
  if (error instanceof HTTPException) {
    if (error.status >= 500) await recordHttpErrorEvent(operatorErrorNotificationDeps(c.env), { error, routePath: operatorErrorRouteKind(c) });
    return error.getResponse();
  }
  console.error(error);
  await recordHttpErrorEvent(operatorErrorNotificationDeps(c.env), { error, routePath: operatorErrorRouteKind(c) });
  return c.text("Internal Server Error", 500);
});
const clientCompanyScopeOf = async (env: Env, user: User): Promise<ClientCompanyUserScope | null> =>
  user.role !== "Owner" && user.role !== "SuperAdmin"
    ? resolveClientCompanyUserScope(await new D1OrganizationRepository(env.DB).listMembershipsForUser(user.id))
    : null;
app.notFound((c) => {
  const path = new URL(c.req.url).pathname;
  if (path.startsWith("/api/") || path === "/health") return c.text("404 Not Found", 404);
  return c.env.ASSETS.fetch(c.req.raw);
});
app.use("/*", async (c, next) => {
  const bodyRejection = await requestBodySizeRejection(c.req.raw);
  if (bodyRejection) return bodyRejection;
  if (isTenantAuthEnabled(c.env)) {
    const attemptRejection = await credentialAttemptRejection(c.req.raw, {
      env: c.env,
      bindings: {
        LOGIN_PAIR_RATE_LIMITER: c.env.LOGIN_PAIR_RATE_LIMITER as RateLimitBinding | undefined,
        LOGIN_IP_RATE_LIMITER: c.env.LOGIN_IP_RATE_LIMITER as RateLimitBinding | undefined,
        SSO_START_IP_RATE_LIMITER: c.env.SSO_START_IP_RATE_LIMITER as RateLimitBinding | undefined,
      },
    });
    if (attemptRejection) return attemptRejection;
  }
  if (!isTenantAuthEnabled(c.env)) {
    const path = new URL(c.req.url).pathname;
    if (
      (!c.env.BASIC_AUTH_USERNAME || !c.env.BASIC_AUTH_PASSWORD || principal(c.req.raw, c.env)) &&
      (path === "/api/roles" ||
        path.startsWith("/api/roles/") ||
        path === "/api/users" ||
        path.startsWith("/api/users/") ||
        path === "/api/audit-events" ||
        path === "/api/tenant/sso-connection" ||
        path === "/api/tenant/settings" ||
        path === "/api/tenants" ||
        path === "/api/organizations" ||
        path.startsWith("/api/organizations/") ||
        path === "/api/clients/import" ||
        path === "/api/tenant/data-export" ||
        path.startsWith("/api/terms/") ||
        path === "/api/application/confirmation" ||
        path.startsWith("/api/auth/sso/"))
    )
      return jsonError("not_found", 404);
  }
  return next();
});
const actorHasPermissionScopes = async (c: { env: Env; get(name: "user"): User | null }, requiredScopes: readonly PermissionScope[]) => {
  const user = currentUser(c);
  if (!user || user.role === "SuperAdmin" || user.role === "Owner") return true;
  const grantedScopes = user.tenantId ? await new D1RoleRepository(c.env.DB).listScopesForUser(user.tenantId, user.id) : [];
  return checkPermissionScopes({ grantedScopes, requiredScopes }) === "allowed";
};
const userVisibleToActor = async (c: { env: Env }, actor: User, targetUserId: string) => {
  return new D1OrganizationRepository(c.env.DB).isUserVisibleToActor(actor.id, targetUserId);
};
const routeScope = (_method: string, path: string): PermissionScope | null => {
  if (path.startsWith("/api/agent-runs")) return "consultation";
  if (path === "/api/clients/import") return "client";
  if (path === "/api/organizations" || path.startsWith("/api/organizations/") || /^\/api\/users\/[^/]+\/organization(s|-views)$/.test(path))
    return "organization";
  if (path === "/api/roles" || path.startsWith("/api/roles/") || path === "/api/users" || path.startsWith("/api/users/")) return "user-and-role";
  if (path === "/api/audit-events") return "audit-log-view";
  if (path.startsWith("/api/consultations")) return "consultation";
  if (path.startsWith("/api/procedures")) return "procedure";
  if (path.startsWith("/api/grant-candidates") || path === "/api/evidence-materials") return "grant";
  if (path === "/api/consents" || path === "/api/employee-events" || path === "/api/employees") return "client";
  return null;
};
app.use("/*", async (c, next) => {
  if (isTenantAuthEnabled(c.env)) {
    const path = new URL(c.req.url).pathname;
    if (
      path === "/health" ||
      path === "/api/notice" ||
      path === "/api/stripe/webhook" ||
      path === "/api/terms/current" ||
      (path.startsWith("/api/auth/") && path !== "/api/auth/me")
    ) {
      c.set("user", null);
      c.set("clientCompanyScope", null);
      await next();
      return;
    }
    const user = await userSessionResolve(
      { token: readUserSessionCookie(c.req.raw), timestamp: now() },
      {
        userRepository: userRepository(c.env),
        sessionRepository: userSessionRepository(c.env),
        sessionTokenCodec: userSessionTokenCodec(),
      },
    );
    if (!user) return jsonError("unauthorized", 401);
    c.set("user", user);
    c.set("clientCompanyScope", await clientCompanyScopeOf(c.env, user));
    await next();
    return;
  }
  c.set("user", null);
  c.set("clientCompanyScope", null);
  if (!c.env.BASIC_AUTH_USERNAME || !c.env.BASIC_AUTH_PASSWORD) return c.text("not configured", 500);
  if (!principal(c.req.raw, c.env))
    return new Response("Unauthorized", { status: 401, headers: { "WWW-Authenticate": 'Basic realm="labor-office-agent-mvp"' } });
  await next();
  if (c.res.status === 404 && !c.req.path.startsWith("/api/") && c.req.path !== "/health") return c.env.ASSETS.fetch(c.req.raw);
});
app.use("/api/*", async (c, next) => {
  const denial = await tenantSubscriptionDenial({
    path: new URL(c.req.url).pathname,
    env: c.env,
    user: currentUser(c),
    subscriptionRepository: new D1SubscriptionRepository(c.env.DB),
  });
  if (denial) return denial;
  await next();
});
app.use("/*", async (c, next) => {
  if (!isTenantAuthEnabled(c.env)) return next();
  const path = new URL(c.req.url).pathname;
  if ((path.startsWith("/api/auth/") && path !== "/api/auth/me") || path === "/health" || path === "/api/notice") return next();
  const user = currentUser(c);
  const clientCompanyScope = c.get("clientCompanyScope");
  const isClientCompanyRoute = clientCompanyScope?.kind === "client";
  if (isClientCompanyRoute && !isClientCompanyUserRouteAllowed(c.req.method, path)) return jsonError("forbidden", 403);
  const requestedClientId = new URL(c.req.url).searchParams.get("clientId");
  if (isClientCompanyRoute && requestedClientId && clientCompanyScope.clientId !== null && requestedClientId !== clientCompanyScope.clientId)
    return jsonError("forbidden", 403);
  const scope = routeScope(c.req.method, path);
  const operation = routeRequirements(c.req.method, path);
  const protectedMutation =
    ["POST", "PUT", "PATCH", "DELETE"].includes(c.req.method) &&
    (/^\/api\/clients(?:\/|$)/.test(path) ||
      /^\/api\/procedures(?:\/|$)/.test(path) ||
      /^\/api\/consultations(?:\/|$)/.test(path) ||
      path === "/api/consents" ||
      path === "/api/employee-events");
  if (
    user?.role === "SuperAdmin" &&
    (path === "/api/clients" ||
      path.startsWith("/api/clients/") ||
      path.startsWith("/api/consultations") ||
      path.startsWith("/api/procedures") ||
      path.startsWith("/api/employees") ||
      path.startsWith("/api/employee-events") ||
      path.startsWith("/api/consents") ||
      path.startsWith("/api/evidence") ||
      path === "/api/grant-courses" ||
      path.startsWith("/api/grant-candidates") ||
      path.startsWith("/api/agent-runs"))
  )
    return jsonError("forbidden", 403);
  if (user && user.role !== "Owner" && (path === "/api/tenant/settings" || path === "/api/tenant/sso-connection" || path === "/api/tenant/data-export"))
    return jsonError("forbidden", 403);
  if (protectedMutation && operation === null && user?.role !== "Owner") return jsonError("forbidden", 403);
  if ((scope || operation) && user && !isClientCompanyRoute) {
    if (user.role === "SuperAdmin" && scope !== null && ["consultation", "procedure", "grant", "client"].includes(scope)) return jsonError("forbidden", 403);
    if (
      (path === "/api/roles" || path.startsWith("/api/roles/") || path === "/api/users" || path.startsWith("/api/users/") || path === "/api/audit-events") &&
      user.tenantId === null
    )
      return jsonError("tenant_required", 403);
    const repository = new D1RoleRepository(c.env.DB);
    const granted =
      user.tenantId === null || user.role === "Owner" || user.role === "SuperAdmin" ? [] : await repository.listScopesForUser(user.tenantId, user.id);
    const operations =
      user.tenantId === null || user.role === "Owner" || user.role === "SuperAdmin" ? [] : await repository.listOperationsForUser(user.tenantId, user.id);
    const operationAllowed = operation?.some(
      (requirement) =>
        checkRoleOperation({
          actor: user,
          grantedScopes: granted,
          grantedOperations: operations,
          operation: requirement.operation,
          visibility: requirement.visibility,
          legacyScopes: ROLE_OPERATION_LEGACY_SCOPES,
        }) === "allowed",
    );
    const legacyAllowed = scope === null ? operation === null : checkPermissionScope({ user, grantedScopes: granted, requiredScope: scope }) === "allowed";
    if (!operationAllowed && !legacyAllowed) return jsonError("forbidden", 403);
  }
  await next();
  if (
    user?.tenantId &&
    path !== "/api/terms/consents" &&
    ["POST", "PUT", "PATCH", "DELETE"].includes(c.req.method) &&
    c.res.status >= 200 &&
    c.res.status < 300
  ) {
    try {
      await recordAuditEvent(new D1AuditEventRepository(c.env.DB), {
        id: id(),
        tenantId: user.tenantId,
        actorUserId: user.id,
        action: routePattern(c.req.method, path),
        targetPath: path,
        status: c.res.status,
        occurredAt: now(),
      });
    } catch (error) {
      console.error(error);
      c.res = jsonError("audit_write_failed", 500);
      return c.res;
    }
  }
  return c.res;
});
app.get("/api/auth/me", (c) => {
  const user = currentUser(c);
  if (!user) return jsonError("unauthorized", 401);
  return c.json({ user: { kind: c.get("clientCompanyScope")?.kind === "client" ? "client" : "office" } });
});
const stripeBillingDeps = (env: Env): StripeBillingDeps => ({
  sessionUserResolver: {
    resolve: async (token) => {
      const user = await userSessionResolve(
        { token, timestamp: now() },
        { userRepository: userRepository(env), sessionRepository: userSessionRepository(env), sessionTokenCodec: userSessionTokenCodec() },
      );
      if (user === null) return null;
      const grantedScopes = user.tenantId ? await new D1RoleRepository(env.DB).listScopesForUser(user.tenantId, user.id) : [];
      return { user, grantedScopes };
    },
  },
  subscriptionRepository: new D1SubscriptionRepository(env.DB),
  stripeClient: new FetchStripeClient({ secretKey: env.STRIPE_SECRET_KEY ?? "" }),
  webhookSignatureVerifier: new WebCryptoStripeSignatureVerifier(),
  webhookEventRepository: new D1StripeWebhookEventRepository(env.DB),
  subscriptionChangeNotifier: { notify: async () => {} },
  tenantContractRepository: new D1TenantContractRepository(env.DB),
  subscriptionEventStore: new D1StripeSubscriptionEventStore(env.DB, () => id()),
  unexpectedSubscriptionNotifier: new ConsoleUnexpectedSubscriptionNotifier(),
  checkoutAttemptRepository: new D1StripeCheckoutAttemptRepository(env.DB),
  termsVersionRepository: new D1TermsVersionRepository(env.DB),
  termsConsentRepository: new D1TermsConsentRepository(env.DB),
  newId: () => id(),
  clock: { nowUnixSeconds: () => Math.floor(Date.now() / 1000) },
});
const stripeBillingResponse = (c: { req: { raw: Request }; env: Env }) => {
  if (!isTenantAuthEnabled(c.env)) return jsonError("not_found", 404);
  return stripeBillingRoutes(stripeBillingDeps(c.env)).fetch(c.req.raw, c.env);
};
app.all("/api/billing/*", (c) => stripeBillingResponse(c));
app.post("/api/stripe/webhook", (c) => stripeBillingResponse(c));
app.post("/api/auth/login", async (c) => {
  if (!isTenantAuthEnabled(c.env)) return jsonError("not_found", 404);
  const input = await readJson<{ email: string; password: string }>(c.req.raw);
  if (!input || typeof input.email !== "string" || typeof input.password !== "string") return jsonError("invalid_request", 400);
  const result = await userLogin(
    { ...input, timestamp: now() },
    {
      userRepository: userRepository(c.env),
      sessionRepository: userSessionRepository(c.env),
      passwordHasher: new WebCryptoPasswordHasher(),
      sessionTokenCodec: userSessionTokenCodec(),
    },
  );
  if (result.outcome === "invalid_credentials") return jsonError("invalid_credentials", 401);
  if (result.user.tenantId) {
    try {
      await recordAuditEvent(new D1AuditEventRepository(c.env.DB), {
        id: id(),
        tenantId: result.user.tenantId,
        actorUserId: result.user.id,
        action: "auth.login",
        targetPath: "/api/auth/login",
        status: 200,
        occurredAt: now(),
      });
    } catch (error) {
      console.error(error);
      return jsonError("audit_write_failed", 500);
    }
  }
  const kind = (await clientCompanyScopeOf(c.env, result.user))?.kind === "client" ? "client" : "office";
  return new Response(
    JSON.stringify({ user: { id: result.user.id, tenantId: result.user.tenantId, email: result.user.email, role: result.user.role, kind } }),
    {
      status: 200,
      headers: { "content-type": "application/json", "Set-Cookie": buildUserSessionSetCookie(result.token, 604800) },
    },
  );
});
app.post("/api/auth/logout", async (c) => {
  if (!isTenantAuthEnabled(c.env)) return jsonError("not_found", 404);
  const token = readUserSessionCookie(c.req.raw);
  const loggedOutUser = token
    ? await userSessionResolve(
        { token, timestamp: now() },
        { userRepository: userRepository(c.env), sessionRepository: userSessionRepository(c.env), sessionTokenCodec: userSessionTokenCodec() },
      )
    : null;
  if (token) await userLogout({ token }, { sessionRepository: userSessionRepository(c.env), sessionTokenCodec: userSessionTokenCodec() });
  if (loggedOutUser?.tenantId) {
    try {
      await recordAuditEvent(new D1AuditEventRepository(c.env.DB), {
        id: id(),
        tenantId: loggedOutUser.tenantId,
        actorUserId: loggedOutUser.id,
        action: "auth.logout",
        targetPath: "/api/auth/logout",
        status: 204,
        occurredAt: now(),
      });
    } catch (error) {
      console.error(error);
      return jsonError("audit_write_failed", 500);
    }
  }
  return new Response(null, { status: 204, headers: { "Set-Cookie": buildUserSessionClearCookie() } });
});
const ssoConnectionResponse = (connection: {
  tenantId: string;
  provider: string;
  clientId: string;
  microsoftTenantId: string | null;
  allowedEmailDomain: string;
  updatedAt: string;
}) => ({
  tenantId: connection.tenantId,
  provider: connection.provider,
  clientId: connection.clientId,
  microsoftTenantId: connection.microsoftTenantId,
  allowedEmailDomain: connection.allowedEmailDomain,
  updatedAt: connection.updatedAt,
});
app.get("/api/tenant/sso-connection", async (c) => {
  if (!isTenantAuthEnabled(c.env)) return jsonError("not_found", 404);
  const user = currentUser(c);
  if (!user) return jsonError("unauthorized", 401);
  const grantedScopes = user.tenantId ? await new D1RoleRepository(c.env.DB).listScopesForUser(user.tenantId, user.id) : [];
  const result = await findTenantSsoConnection(
    { actor: user, tenantId: user.tenantId ?? "", grantedScopes },
    { connectionRepository: new D1TenantSsoConnectionRepository(c.env.DB) },
  );
  if (result.outcome === "forbidden") return jsonError("forbidden", 403);
  if (result.outcome === "not_configured") return jsonError("not_configured", 404);
  return c.json({ connection: ssoConnectionResponse(result.connection) });
});
app.get("/api/tenant/data-export", async (c) => {
  if (!isTenantAuthEnabled(c.env)) return jsonError("not_found", 404);
  const user = currentUser(c);
  if (user?.role !== "Owner" || user.tenantId === null) return jsonError("forbidden", 403);
  const result = await exportTenantDataForRetention({ tenantId: user.tenantId, now: now() }, { tenantDataRepository: new D1TenantDataRepository(c.env.DB) });
  if (result.status === "tenant-not-found") return jsonError("not_found", 404);
  if (result.status === "export-unavailable") return jsonError("export_unavailable", 409);
  try {
    await recordAuditEvent(new D1AuditEventRepository(c.env.DB), {
      id: id(),
      tenantId: user.tenantId,
      actorUserId: user.id,
      action: "tenant.data.export",
      targetPath: "/api/tenant/data-export",
      status: 200,
      occurredAt: now(),
    });
  } catch (error) {
    console.error(error);
    return jsonError("audit_write_failed", 500);
  }
  return new Response(JSON.stringify(result.data), { status: 200, headers: { "content-type": "application/json", "content-disposition": "attachment" } });
});
app.put("/api/tenant/sso-connection", async (c) => {
  if (!isTenantAuthEnabled(c.env)) return jsonError("not_found", 404);
  const user = currentUser(c);
  if (!user) return jsonError("unauthorized", 401);
  const grantedScopes = user.tenantId ? await new D1RoleRepository(c.env.DB).listScopesForUser(user.tenantId, user.id) : [];
  const input = await readJson<{ provider?: unknown; clientId?: unknown; clientSecret?: unknown; microsoftTenantId?: unknown; allowedEmailDomain?: unknown }>(
    c.req.raw,
  );
  if (
    !input ||
    typeof input.provider !== "string" ||
    typeof input.clientId !== "string" ||
    typeof input.clientSecret !== "string" ||
    (input.microsoftTenantId !== null && typeof input.microsoftTenantId !== "string") ||
    typeof input.allowedEmailDomain !== "string"
  )
    return jsonError("invalid_request", 400);
  const result = await saveTenantSsoConnection(
    {
      actor: user,
      tenantId: user.tenantId ?? "",
      grantedScopes,
      provider: input.provider as "google" | "microsoft",
      clientId: input.clientId,
      clientSecret: input.clientSecret,
      microsoftTenantId: input.microsoftTenantId,
      allowedEmailDomain: input.allowedEmailDomain,
      timestamp: now(),
    },
    {
      connectionRepository: new D1TenantSsoConnectionRepository(c.env.DB),
      secretBox: await WebCryptoSecretBox.fromBase64Key(c.env.SSO_SECRET_KEY ?? ""),
      auditEventRepository: new D1AuditEventRepository(c.env.DB),
      newId: id,
    },
  );
  if (result.outcome === "forbidden") return jsonError("forbidden", 403);
  if (result.outcome === "invalid_input") return jsonError(result.reason, 400);
  return c.json({ connection: ssoConnectionResponse(result.connection) });
});
app.get("/api/auth/sso/start", async (c) => {
  if (!isTenantAuthEnabled(c.env)) return jsonError("not_found", 404);
  const result = await startSsoLogin(
    { tenantId: c.req.query("tenantId") ?? "", redirectUri: `${new URL(c.req.url).origin}/api/auth/sso/callback`, timestamp: now() },
    {
      connectionRepository: new D1TenantSsoConnectionRepository(c.env.DB),
      loginAttemptRepository: new D1TenantSsoLoginAttemptRepository(c.env.DB),
      oidcClient: new FetchOidcClient(),
      loginSecrets: new WebCryptoSsoLoginSecretGenerator(),
    },
  );
  if (!result.location) return jsonError("sso_not_configured", 404);
  return new Response(null, { status: 302, headers: { Location: result.location } });
});
app.get("/api/auth/sso/callback", async (c) => {
  if (!isTenantAuthEnabled(c.env)) return jsonError("not_found", 404);
  const result = await completeSsoLogin(
    {
      state: c.req.query("state") ?? null,
      code: c.req.query("code") ?? null,
      redirectUri: `${new URL(c.req.url).origin}/api/auth/sso/callback`,
      timestamp: now(),
    },
    {
      loginAttemptRepository: new D1TenantSsoLoginAttemptRepository(c.env.DB),
      connectionRepository: new D1TenantSsoConnectionRepository(c.env.DB),
      secretBox: { open: async (ciphertext) => (await WebCryptoSecretBox.fromBase64Key(c.env.SSO_SECRET_KEY ?? "")).open(ciphertext) },
      oidcClient: new FetchOidcClient(),
      loginSecrets: new WebCryptoSsoLoginSecretGenerator(),
      userRepository: userRepository(c.env),
      sessionRepository: userSessionRepository(c.env),
      sessionTokenCodec: userSessionTokenCodec(),
      auditEventRepository: new D1AuditEventRepository(c.env.DB),
      newId: id,
    },
  );
  if (result.outcome === "rejected") {
    const status = ["state_invalid", "state_expired", "code_missing"].includes(result.reason) ? 400 : result.reason === "token_rejected" ? 401 : 403;
    return jsonError(result.reason, status);
  }
  return new Response(null, { status: 302, headers: { Location: "/", "Set-Cookie": buildUserSessionSetCookie(result.token, 604800) } });
});
app.get("/health", (c) => c.json({ status: "ok" }));
app.get("/api/notice", (c) => c.json(notice));

registerMeRoutes(app);
registerClientRoutes(app);
registerEmployeeRoutes(app);
registerEvidenceRoutes(app);
registerAgentRunRoutes(app);
registerAiUsageRoutes(app);
registerGrantRoutes(app);
registerConsentRoutes(app);
registerConsultationRoutes(app);
registerProcedureRoutes(app);

app.get("/api/roles", async (c) => {
  const user = currentUser(c);
  if (!user?.tenantId) return jsonError("tenant_required", 403);
  const roles = await listRoles(new D1RoleRepository(c.env.DB), { tenantId: user.tenantId });
  return c.json({ roles: roles.map((role) => ({ id: role.id, name: role.name, scopes: role.scopes, operations: role.operations })) });
});
app.post("/api/roles", async (c) => {
  const user = currentUser(c);
  if (!user?.tenantId) return jsonError("tenant_required", 403);
  const input = await readJson<{ name?: unknown; scopes?: unknown; operations?: unknown }>(c.req.raw);
  if (
    !input ||
    typeof input.name !== "string" ||
    (input.scopes !== undefined && (!Array.isArray(input.scopes) || input.scopes.some((scope) => typeof scope !== "string"))) ||
    (input.operations !== undefined &&
      (!Array.isArray(input.operations) ||
        input.operations.some(
          (grant) =>
            typeof grant !== "object" ||
            grant === null ||
            typeof (grant as { operation?: unknown }).operation !== "string" ||
            typeof (grant as { visibility?: unknown }).visibility !== "string",
        )))
  )
    return jsonError("invalid_body", 400);
  const scopes = [...new Set((input.scopes ?? []) as string[])];
  const operations = (input.operations ?? []) as RoleOperationGrant[];
  const validScopes = scopes.filter(isPermissionScope);
  const repository = new D1RoleRepository(c.env.DB);
  if (operations.some((grant) => !isRoleOperation(grant.operation))) return jsonError("invalid_operation", 400);
  if (operations.some((grant) => !isRoleOperationVisibility(grant.visibility))) return jsonError("invalid_visibility", 400);
  if (user.role !== "Owner" && user.role !== "SuperAdmin") {
    const grants = await repository.listOperationsForUser(user.tenantId, user.id);
    const actorScopes = await repository.listScopesForUser(user.tenantId, user.id);
    if (
      !(await actorHasPermissionScopes(c, validScopes)) ||
      operations.some(
        (grant) =>
          checkRoleOperation({
            actor: user,
            grantedScopes: actorScopes,
            grantedOperations: grants,
            operation: grant.operation,
            visibility: grant.visibility,
            legacyScopes: ROLE_OPERATION_LEGACY_SCOPES,
          }) !== "allowed",
      )
    )
      return jsonError("scope_not_granted", 403);
  }
  const result = await createRole(repository, { tenantId: user.tenantId, name: input.name, scopes, operations }, () => new Date(), id);
  if (!result.ok) return jsonError(result.error, result.error === "role_name_taken" || result.error === "reserved_role_name" ? 409 : 400);
  return c.json({ role: { id: result.role.id, name: result.role.name, scopes: result.role.scopes, operations: result.role.operations } }, 201);
});
app.put("/api/roles/:id", async (c) => {
  const user = currentUser(c);
  if (!user?.tenantId) return jsonError("tenant_required", 403);
  const input = await readJson<{ name?: unknown; scopes?: unknown; operations?: unknown }>(c.req.raw);
  if (
    !input ||
    typeof input.name !== "string" ||
    (input.scopes !== undefined && (!Array.isArray(input.scopes) || input.scopes.some((scope) => typeof scope !== "string"))) ||
    (input.operations !== undefined &&
      (!Array.isArray(input.operations) ||
        input.operations.some(
          (grant) =>
            typeof grant !== "object" ||
            grant === null ||
            typeof (grant as { operation?: unknown }).operation !== "string" ||
            typeof (grant as { visibility?: unknown }).visibility !== "string",
        )))
  )
    return jsonError("invalid_body", 400);
  const repository = new D1RoleRepository(c.env.DB);
  const current = await repository.findByIdInTenant(user.tenantId, c.req.param("id"));
  if (!current) return jsonError("role_not_found", 404);
  if (!(await actorHasPermissionScopes(c, current.scopes))) return jsonError("scope_not_granted", 403);
  const scopes = input.scopes === undefined ? [...current.scopes] : [...new Set(input.scopes as string[])];
  if (!(await actorHasPermissionScopes(c, scopes.filter(isPermissionScope)))) return jsonError("scope_not_granted", 403);
  const operations = input.operations === undefined ? undefined : (input.operations as RoleOperationGrant[]);
  const actorScopes = await repository.listScopesForUser(user.tenantId, user.id);
  const actorOperations = await repository.listOperationsForUser(user.tenantId, user.id);
  if (
    checkRoleOperation({
      actor: user,
      grantedScopes: actorScopes,
      grantedOperations: actorOperations,
      operation: "role-manage",
      visibility: "tenant",
      legacyScopes: ROLE_OPERATION_LEGACY_SCOPES,
    }) !== "allowed"
  )
    return jsonError("scope_not_granted", 403);
  if (
    current.operations?.some(
      (grant) =>
        checkRoleOperation({
          actor: user,
          grantedScopes: actorScopes,
          grantedOperations: actorOperations,
          operation: grant.operation,
          visibility: grant.visibility,
          legacyScopes: ROLE_OPERATION_LEGACY_SCOPES,
        }) !== "allowed",
    )
  )
    return jsonError("scope_not_granted", 403);
  if (operations?.some((grant) => !isRoleOperation(grant.operation))) return jsonError("invalid_operation", 400);
  if (operations?.some((grant) => !isRoleOperationVisibility(grant.visibility))) return jsonError("invalid_visibility", 400);
  if (
    operations?.some(
      (grant) =>
        checkRoleOperation({
          actor: user,
          grantedScopes: actorScopes,
          grantedOperations: actorOperations,
          operation: grant.operation,
          visibility: grant.visibility,
          legacyScopes: ROLE_OPERATION_LEGACY_SCOPES,
        }) !== "allowed",
    )
  )
    return jsonError("scope_not_granted", 403);
  const result = await updateRole(repository, { tenantId: user.tenantId, roleId: c.req.param("id"), name: input.name, scopes, operations }, () => new Date());
  if (!result.ok) {
    if (result.error === "role_not_found") return jsonError(result.error, 404);
    return jsonError(result.error, result.error === "role_name_taken" || result.error === "reserved_role_name" ? 409 : 400);
  }
  return c.json({ role: { id: result.role.id, name: result.role.name, scopes: result.role.scopes, operations: result.role.operations } });
});
app.delete("/api/roles/:id", async (c) => {
  const user = currentUser(c);
  if (!user?.tenantId) return jsonError("tenant_required", 403);
  const repository = new D1RoleRepository(c.env.DB);
  const current = await repository.findByIdInTenant(user.tenantId, c.req.param("id"));
  if (current) {
    if (!(await actorHasPermissionScopes(c, current.scopes))) return jsonError("scope_not_granted", 403);
    const actorScopes = await repository.listScopesForUser(user.tenantId, user.id);
    const actorOperations = await repository.listOperationsForUser(user.tenantId, user.id);
    if (
      checkRoleOperation({
        actor: user,
        grantedScopes: actorScopes,
        grantedOperations: actorOperations,
        operation: "role-manage",
        visibility: "tenant",
        legacyScopes: ROLE_OPERATION_LEGACY_SCOPES,
      }) !== "allowed"
    )
      return jsonError("scope_not_granted", 403);
    if (
      current.operations?.some(
        (grant) =>
          checkRoleOperation({
            actor: user,
            grantedScopes: actorScopes,
            grantedOperations: actorOperations,
            operation: grant.operation,
            visibility: grant.visibility,
            legacyScopes: ROLE_OPERATION_LEGACY_SCOPES,
          }) !== "allowed",
      )
    )
      return jsonError("scope_not_granted", 403);
  }
  await deleteRole(repository, { tenantId: user.tenantId, roleId: c.req.param("id") });
  return new Response(null, { status: 204 });
});
app.get("/api/users", async (c) => {
  const user = currentUser(c);
  if (!user?.tenantId) return jsonError("tenant_required", 403);
  const users = await listUsers(
    { userRepository: userRepository(c.env), roleRepository: new D1RoleRepository(c.env.DB), userClientRepository: new D1UserClientRepository(c.env.DB) },
    { tenantId: user.tenantId },
  );
  const roleRepository = new D1RoleRepository(c.env.DB);
  const actorScopes = await roleRepository.listScopesForUser(user.tenantId, user.id);
  const actorOperations = await roleRepository.listOperationsForUser(user.tenantId, user.id);
  const hasTenantVisibility =
    user.role === "Owner" ||
    actorScopes.includes("user-and-role") ||
    actorOperations.some((grant) => grant.operation === "user-manage" && grant.visibility === "tenant");
  const visibleUsers = hasTenantVisibility
    ? users
    : (await Promise.all(users.map(async (target) => ((await userVisibleToActor(c, user, target.id)) ? target : null)))).filter(
        (target): target is (typeof users)[number] => target !== null,
      );
  return c.json({ users: visibleUsers });
});
app.get("/api/tenants", tenantListHandler);
app.post("/api/tenants", tenantCreateHandler);
app.post("/api/users", userCreateHandler);
app.get("/api/organizations", organizationListHandler);
app.get("/api/organizations/:id", organizationFindHandler);
app.post("/api/organizations", organizationCreateHandler);
app.put("/api/organizations/:id", organizationUpdateHandler);
app.put("/api/users/:id/organizations", userOrganizationMembershipHandler);
app.put("/api/users/:id/organization-views", userOrganizationViewHandler);
app.post("/api/users/import", userImportHandler);
app.post("/api/organizations/import", organizationImportHandler);
app.post("/api/clients/import", clientImportHandler);
app.get("/api/tenant/settings", tenantSettingsGetHandler);
app.put("/api/tenant/settings", tenantSettingsUpdateHandler);
app.put("/api/users/:id/roles", async (c) => {
  const user = currentUser(c);
  if (!user?.tenantId) return jsonError("tenant_required", 403);
  const tenantId = user.tenantId;
  const input = await readJson<{ roleIds?: unknown }>(c.req.raw);
  if (!input || !Array.isArray(input.roleIds) || input.roleIds.some((roleId) => typeof roleId !== "string")) return jsonError("invalid_body", 400);
  const roleRepository = new D1RoleRepository(c.env.DB);
  const targetUser = await userRepository(c.env).findByIdInTenant(tenantId, c.req.param("id"));
  if (!targetUser) return jsonError("user_not_found", 404);
  const roleIds = [...new Set(input.roleIds)];
  const requestedRoles = await Promise.all(roleIds.map((roleId) => roleRepository.findByIdInTenant(tenantId, roleId)));
  if (requestedRoles.some((role) => role === null)) return jsonError("role_not_found", 400);
  const existingRoleIds = await roleRepository.listRoleIdsForUser(tenantId, targetUser.id);
  const existingRoles = await Promise.all(existingRoleIds.map((roleId) => roleRepository.findByIdInTenant(tenantId, roleId)));
  const existingRoleIdSet = new Set(existingRoleIds);
  const requestedRoleIdSet = new Set(roleIds);
  const changedRoleIdSet = new Set([...existingRoleIds, ...roleIds].filter((roleId) => existingRoleIdSet.has(roleId) !== requestedRoleIdSet.has(roleId)));
  const rolesToAuthorize = [...existingRoles, ...requestedRoles].filter((role) => role !== null && changedRoleIdSet.has(role.id));
  const requiredScopes = [...new Set(rolesToAuthorize.flatMap((role) => role?.scopes ?? []))];
  if (!(await actorHasPermissionScopes(c, requiredScopes))) return jsonError("scope_not_granted", 403);
  const actorScopes = await roleRepository.listScopesForUser(tenantId, user.id);
  const actorOperations = await roleRepository.listOperationsForUser(tenantId, user.id);
  const roleManageableAcrossTenant = actorOperations.some((grant) => grant.operation === "role-manage" && grant.visibility === "tenant");
  const roleManageableViewable = actorOperations.some((grant) => grant.operation === "role-manage" && grant.visibility === "viewable-organizations");
  if (!roleManageableAcrossTenant && roleManageableViewable && !actorScopes.includes("user-and-role")) {
    if (!(await userVisibleToActor(c, user, targetUser.id))) return jsonError("forbidden", 403);
  }
  for (const role of rolesToAuthorize) {
    for (const grant of role?.operations ?? [])
      if (
        checkRoleOperation({
          actor: user,
          grantedScopes: actorScopes,
          grantedOperations: actorOperations,
          operation: grant.operation,
          visibility: grant.visibility,
          legacyScopes: ROLE_OPERATION_LEGACY_SCOPES,
        }) !== "allowed"
      )
        return jsonError("scope_not_granted", 403);
  }
  const result = await replaceUserRoles({ userRepository: userRepository(c.env), roleRepository }, { tenantId, userId: c.req.param("id"), roleIds });
  if (!result.ok) return jsonError(result.error, result.error === "user_not_found" ? 404 : 400);
  return c.json({ roleIds: result.roleIds });
});
app.put("/api/users/:id/clients", async (c) => {
  const user = currentUser(c);
  if (!user?.tenantId) return jsonError("tenant_required", 403);
  const input = await readJson<{ clientIds?: unknown }>(c.req.raw);
  if (!input || !Array.isArray(input.clientIds) || input.clientIds.some((clientId) => typeof clientId !== "string")) return jsonError("invalid_body", 400);
  const clientRepository = new D1ClientRepository(c.env.DB);
  const userClientRepository = new D1UserClientRepository(c.env.DB);
  const targetUser = await userRepository(c.env).findByIdInTenant(user.tenantId, c.req.param("id"));
  if (!targetUser) return jsonError("user_not_found", 404);
  const roleRepository = new D1RoleRepository(c.env.DB);
  const actorScopes = await roleRepository.listScopesForUser(user.tenantId, user.id);
  const actorOperations = await roleRepository.listOperationsForUser(user.tenantId, user.id);
  const userManageableAcrossTenant = actorOperations.some((grant) => grant.operation === "user-manage" && grant.visibility === "tenant");
  const legacyUserAndRoleScope = actorScopes.includes("user-and-role");
  if (
    !userManageableAcrossTenant &&
    !legacyUserAndRoleScope &&
    actorOperations.some((grant) => (grant.operation === "user-manage" || grant.operation === "role-manage") && grant.visibility === "viewable-organizations")
  ) {
    if (!(await userVisibleToActor(c, user, targetUser.id))) return jsonError("forbidden", 403);
  }
  const clientIds = [...new Set(input.clientIds)];
  for (const clientId of clientIds) if ((await clientRepository.findTenantIdByClientId(clientId)) !== user.tenantId) return jsonError("client_not_found", 400);
  const existingClientIds = await userClientRepository.listClientIdsForUser(targetUser.id);
  const targetVisibleToActor = await userVisibleToActor(c, user, targetUser.id);
  const actorAssignedClientIds = await userClientRepository.listClientIdsForUser(user.id);
  const actorViewableClientIds =
    user.role === "Owner" || user.role === "SuperAdmin"
      ? []
      : targetVisibleToActor && actorOperations.some((grant) => grant.operation === "user-manage" && grant.visibility === "viewable-organizations")
        ? [...new Set([...actorAssignedClientIds, ...(await viewableOrganizationClientIds(c, user))])]
        : actorAssignedClientIds;
  const existingClientIdSet = new Set(existingClientIds);
  const requestedClientIdSet = new Set(clientIds);
  const changedClientIds = [...new Set([...existingClientIds, ...clientIds])].filter(
    (clientId) => existingClientIdSet.has(clientId) !== requestedClientIdSet.has(clientId),
  );
  for (const clientId of changedClientIds) {
    const clientTenantId = await clientRepository.findTenantIdByClientId(clientId);
    if (!userManageableAcrossTenant && checkUserClientAccess({ user, clientTenantId, viewableClientIds: actorViewableClientIds, clientId }) === "denied")
      return jsonError("client_not_granted", 403);
  }
  const result = await replaceUserClients(
    { userRepository: userRepository(c.env), clientRepository, userClientRepository },
    { tenantId: user.tenantId, userId: targetUser.id, clientIds },
  );
  if (!result.ok) return jsonError(result.error, result.error === "user_not_found" ? 404 : 400);
  return c.json({ clientIds: result.clientIds });
});
app.get("/api/audit-events", async (c) => {
  const user = currentUser(c);
  if (!user?.tenantId) return jsonError("tenant_required", 403);
  const limitValue = c.req.query("limit");
  const offsetValue = c.req.query("offset");
  const limit = limitValue === undefined ? 50 : Number(limitValue);
  const offset = offsetValue === undefined ? 0 : Number(offsetValue);
  const result = await listAuditEvents(new D1AuditEventRepository(c.env.DB), { tenantId: user.tenantId, limit, offset });
  if (!result.ok) return jsonError(result.error, 400);
  return c.json({ events: result.events });
});
app.post("/api/eval/judge", async (c) => {
  if (isTenantAuthEnabled(c.env) ? currentUser(c)?.role !== "SuperAdmin" : false) return jsonError("forbidden", 403);
  const input = await readJson<{ expectedConclusion: string; answer: string }>(c.req.raw);
  if (!input || typeof input.expectedConclusion !== "string" || typeof input.answer !== "string") return jsonError("invalid_request", 400);
  return c.json(evalConclusionJudge(input));
});
app.route("/", termsRoutes);
type TypedResponse = Omit<Response, "json"> & { json(): Promise<{ disposition?: string } & Record<string, unknown>> };
const worker = Object.assign(app, {
  scheduled: async (event: ScheduledEvent, environment: Env) => {
    const deps = operatorErrorNotificationDeps(environment);
    try {
      await runScheduledWithOperatorNotice(deps, {
        cron: event.cron,
        run: async () => {
          await sweepDeletableTenantData(
            { now: new Date().toISOString(), enabled: isTenantAuthEnabled(environment) },
            { tenantDataRepository: new D1TenantDataRepository(environment.DB) },
          );
        },
      });
    } finally {
      await sendDailyOperatorDigest(deps);
    }
  },
});
export default worker as unknown as {
  fetch: typeof app.fetch;
  request: (...arguments_: Parameters<typeof app.request>) => Promise<TypedResponse>;
  scheduled: (event: { scheduledTime: number; cron: string }, environment: Env) => Promise<void>;
  routes: typeof app.routes;
};
