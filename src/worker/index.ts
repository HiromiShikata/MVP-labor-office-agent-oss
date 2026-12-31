import { Hono } from "hono";
import { WorkersAiArticleProposer, WorkersAiBindingArticleGenerator } from "../adapter/ai/WorkersAiArticleProposer";
import { WorkersAiConsultationAnswerGenerator } from "../adapter/ai/WorkersAiConsultationAnswerGenerator";
import { WebCryptoPasswordHasher } from "../adapter/crypto/WebCryptoPasswordHasher";
import { WebCryptoSecretBox } from "../adapter/crypto/WebCryptoSecretBox";
import { WebCryptoSsoLoginSecretGenerator } from "../adapter/crypto/WebCryptoSsoLoginSecretGenerator";
import { WebCryptoUserSessionTokenCodec } from "../adapter/crypto/WebCryptoUserSessionTokenCodec";
import { D1AiUsageRecordRepository } from "../adapter/d1/D1AiUsageRecordRepository";
import { D1AuditEventRepository } from "../adapter/d1/D1AuditEventRepository";
import { D1ClientRepository } from "../adapter/d1/D1ClientRepository";
import { D1ConsentRepository } from "../adapter/d1/D1ConsentRepository";
import { D1ConsultationRepository } from "../adapter/d1/D1ConsultationRepository";
import { D1EmployeeRepository } from "../adapter/d1/D1EmployeeRepository";
import { D1EvidenceMaterialRepository } from "../adapter/d1/D1EvidenceMaterialRepository";
import { D1GrantCandidateRepository } from "../adapter/d1/D1GrantCandidateRepository";
import { D1OrganizationRepository } from "../adapter/d1/D1OrganizationRepository";
import { D1ProcedureRepository } from "../adapter/d1/D1ProcedureRepository";
import { D1RoleRepository } from "../adapter/d1/D1RoleRepository";
import { D1TenantDataRepository } from "../adapter/d1/D1TenantDataRepository";
import { D1TenantSsoConnectionRepository } from "../adapter/d1/D1TenantSsoConnectionRepository";
import { D1TenantSsoLoginAttemptRepository } from "../adapter/d1/D1TenantSsoLoginAttemptRepository";
import { D1UserClientRepository } from "../adapter/d1/D1UserClientRepository";
import { D1UserRepository } from "../adapter/d1/D1UserRepository";
import { D1UserSessionRepository } from "../adapter/d1/D1UserSessionRepository";
import { FetchOidcClient } from "../adapter/oidc/FetchOidcClient";
import { MODEL_EVALUATION_RECORD } from "../domain/ai/model-evaluation-record";
import { checkPermissionScope } from "../domain/role/check-permission-scope";
import { checkPermissionScopes } from "../domain/role/check-permission-scopes";
import { checkRoleOperation } from "../domain/role/check-role-operation";
import { isPermissionScope, type PermissionScope } from "../domain/role/permission-scope";
import {
  isRoleOperation,
  isRoleOperationVisibility,
  ROLE_OPERATION_LEGACY_SCOPES,
  type RoleOperation,
  type RoleOperationGrant,
  type RoleOperationVisibility,
} from "../domain/role/role-operation";
import { checkClientAccess, type Principal } from "../domain/tenant/assert-client-access";
import { checkTenantClientAccess } from "../domain/tenant/assert-tenant-client-access";
import { isTenantAuthEnabled } from "../domain/tenant/tenant-auth-flag";
import { aiUsageRecordList } from "../domain/usecase/ai-usage-record-list";
import { listAuditEvents } from "../domain/usecase/audit-event-list";
import { recordAuditEvent } from "../domain/usecase/audit-event-record";
import { consentFind } from "../domain/usecase/consent-find";
import { consentRecord } from "../domain/usecase/consent-record";
import { consultationApprove } from "../domain/usecase/consultation-approve";
import { type ConsultationCreatePorts, consultationCreate } from "../domain/usecase/consultation-create";
import { consultationFind } from "../domain/usecase/consultation-find";
import { consultationList } from "../domain/usecase/consultation-list";
import { consultationReviewRequest } from "../domain/usecase/consultation-review-request";
import { employeeList } from "../domain/usecase/employee-list";
import { evalConclusionJudge } from "../domain/usecase/eval-conclusion-judge";
import { evidenceMaterialRegister, parseEvidenceMaterialInput } from "../domain/usecase/evidence-material-register";
import { grantCandidateGenerate } from "../domain/usecase/grant-candidate-generate";
import { grantCandidateList } from "../domain/usecase/grant-candidate-list";
import { procedureBulkApprove } from "../domain/usecase/procedure-bulk-approve";
import { procedureCreateFromEmployeeEvent } from "../domain/usecase/procedure-create-from-employee-event";
import { procedureDraftEdit } from "../domain/usecase/procedure-draft-edit";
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
import { organizationCreateHandler, organizationFindHandler, organizationListHandler, organizationUpdateHandler } from "./organization-handlers";
import { organizationImportHandler } from "./organization-import-handler";
import { requestBodySizeRejection } from "./request-body-limit";
import { tenantCreateHandler, tenantListHandler } from "./tenant-handlers";
import { tenantSettingsGetHandler, tenantSettingsUpdateHandler } from "./tenant-settings-handler";
import { userCreateHandler } from "./user-create-handler";
import { userImportHandler } from "./user-import-handler";
import { userOrganizationMembershipHandler, userOrganizationViewHandler } from "./user-organization-handlers";
import { buildUserSessionClearCookie, buildUserSessionSetCookie, readUserSessionCookie } from "./user-session-cookie";

type Env = {
  DB: D1Database;
  AI: { run(model: string, input: unknown): Promise<unknown> };
  BASIC_AUTH_USERNAME?: string;
  BASIC_AUTH_PASSWORD?: string;
  CLIENT_CREDENTIALS?: string;
  TENANT_AUTH_ENABLED?: string;
  SSO_SECRET_KEY?: string;
  CREDENTIAL_ATTEMPT_LIMIT?: string;
  LOGIN_PAIR_RATE_LIMITER?: RateLimitBinding;
  LOGIN_IP_RATE_LIMITER?: RateLimitBinding;
  SSO_START_IP_RATE_LIMITER?: RateLimitBinding;
};
const notice = {
  purpose: "労務相談への回答、入退社等の手続き案の作成、期限管理、根拠資料の表示およびAI品質評価のために利用します。",
  retention: "利用目的に必要な期間保存し、不要となったデータは削除します。",
  consent: "個人データを入力して送信する前に、利用目的と保存期間を確認し同意してください。",
  scope: "このMVPは架空データのみを扱います。",
  noticeVersion: "v1",
};
const id = () => crypto.randomUUID();
const now = () => new Date().toISOString();
const jsonError = (message: string, status: 400 | 401 | 403 | 404 | 409 | 429 | 500) =>
  new Response(JSON.stringify({ error: message }), { status, headers: { "content-type": "application/json" } });
function principal(request: Request, env: Env): Principal | null {
  const authorization = request.headers.get("Authorization");
  if (!authorization?.startsWith("Basic ")) return null;
  let decoded: string;
  try {
    decoded = atob(authorization.slice(6));
  } catch {
    return null;
  }
  const separator = decoded.indexOf(":");
  if (separator < 0) return null;
  const username = decoded.slice(0, separator);
  const password = decoded.slice(separator + 1);
  if (username === env.BASIC_AUTH_USERNAME && password === env.BASIC_AUTH_PASSWORD) return { role: "office", clientId: null };
  try {
    const credentials = JSON.parse(env.CLIENT_CREDENTIALS ?? "[]") as Array<{ username?: string; password?: string; clientId?: string }>;
    const credential = credentials.find((item) => item.username === username && item.password === password && typeof item.clientId === "string");
    return credential?.clientId ? { role: "client", clientId: credential.clientId } : null;
  } catch {
    return null;
  }
}
const effectiveClientId = (request: Request, env: Env) =>
  request.url.includes("clientId=")
    ? new URL(request.url).searchParams.get("clientId")
    : (request.headers.get("X-Client-Id") ?? principal(request, env)?.clientId ?? null);
const permitted = (request: Request, env: Env, clientId: string) => {
  const scope = request.headers.get("X-Client-Id");
  const authenticatedPrincipal = principal(request, env);
  return Boolean(authenticatedPrincipal && (!scope || scope === clientId) && checkClientAccess(authenticatedPrincipal, { clientId }) === "allowed");
};
const readJson = async <T>(request: Request): Promise<T | null> => {
  try {
    return (await request.json()) as T;
  } catch {
    return null;
  }
};
const consultationRepository = (env: Env) => new D1ConsultationRepository(env.DB);
const consentRepository = (env: Env) => new D1ConsentRepository(env.DB);
const procedureRepository = (env: Env) => new D1ProcedureRepository(env.DB);
const employeeRepository = (env: Env) => new D1EmployeeRepository(env.DB);
const generator = (env: Env) => new WorkersAiConsultationAnswerGenerator(env.AI);
const articleProposer = (env: Env) => new WorkersAiArticleProposer(new WorkersAiBindingArticleGenerator(env.AI));
const mapGrantCandidate = (candidate: Awaited<ReturnType<typeof grantCandidateList>>["candidates"][number]) => ({
  id: candidate.id,
  clientId: candidate.clientId,
  courseName: candidate.courseName,
  sourceUrl: candidate.sourceUrl,
  requirementCount: candidate.requirementCount,
  confirmedRequirementCount: candidate.confirmedRequirementCount,
  unconfirmedRequirementCount: candidate.unconfirmedRequirementCount,
  basis: candidate.basis,
  notice: "受給可否は社労士が確認します",
});
const mapConsultation = (item: Awaited<ReturnType<typeof consultationList>>["consultations"][number]) => ({
  id: item.id,
  clientId: item.clientId,
  subject: item.subject,
  status: item.status,
  createdAt: item.createdAt,
  updatedAt: item.updatedAt,
});
const mapProcedure = (item: Awaited<ReturnType<ReturnType<typeof procedureRepository>["find"]>>) =>
  item && {
    id: item.id,
    clientId: item.clientId,
    employeeId: item.employeeId,
    kind: item.kind,
    status: item.status,
    eventDate: item.eventDate,
    createdAt: item.createdAt,
  };
type WorkerContext = { Bindings: Env; Variables: { user: User | null; clientCompanyScope: ClientCompanyUserScope | null } };
type ClientCompanyScopeContext = { get(name: "clientCompanyScope"): ClientCompanyUserScope | null };
const clientCompanyScopeOf = async (env: Env, user: User): Promise<ClientCompanyUserScope | null> => {
  if (user.role !== null) return null;
  const scope = resolveClientCompanyUserScope(await new D1OrganizationRepository(env.DB).listMembershipsForUser(user.id));
  return scope;
};
const ownClientIdOf = (c: ClientCompanyScopeContext) => {
  const scope = c.get("clientCompanyScope");
  return scope?.kind === "client" ? scope.clientId : null;
};
const app = new Hono<WorkerContext>();
const userRepository = (env: Env) => new D1UserRepository(env.DB);
const userSessionRepository = (env: Env) => new D1UserSessionRepository(env.DB);
const userSessionTokenCodec = () => new WebCryptoUserSessionTokenCodec();
const currentUser = (c: { get(name: "user"): User | null }) => c.get("user");
app.use("/*", async (c, next) => {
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
        path.startsWith("/api/auth/sso/"))
    )
      return jsonError("not_found", 404);
  }
  return next();
});
const isOffice = (c: { env: Env; req: { raw: Request }; get(name: "user"): User | null }) =>
  isTenantAuthEnabled(c.env) ? currentUser(c) !== null : principal(c.req.raw, c.env)?.role === "office";
const operationGrantsFor = (grants: readonly RoleOperationGrant[], operation: RoleOperation) => grants.filter((grant) => grant.operation === operation);
const legacyScopeApplies = async (c: { env: Env }, user: User, operation: RoleOperation) => {
  if (!user.tenantId) return false;
  const scopes = await new D1RoleRepository(c.env.DB).listScopesForUser(user.tenantId, user.id);
  return scopes.some((scope) => ROLE_OPERATION_LEGACY_SCOPES[operation].includes(scope));
};
const tenantPermitted = async (c: { req: { raw: Request }; env: Env; get(name: "user"): User | null } & ClientCompanyScopeContext, clientId: string) => {
  if (!isTenantAuthEnabled(c.env)) return permitted(c.req.raw, c.env, clientId);
  const user = currentUser(c);
  if (user === null) return false;
  const clientCompanyScope = c.get("clientCompanyScope");
  if (clientCompanyScope?.kind === "client")
    return (
      clientCompanyScope.clientId !== null &&
      clientCompanyScope.clientId === clientId &&
      (await new D1ClientRepository(c.env.DB).findTenantIdByClientId(clientId)) === user.tenantId
    );
  const clientTenantId = await new D1ClientRepository(c.env.DB).findTenantIdByClientId(clientId);
  if (checkTenantClientAccess(user, clientTenantId) !== "allowed") return false;
  if (user.role === "SuperAdmin") return false;
  if (user.role === "Owner") return true;
  const requirements = routeRequirements(c.req.raw.method, new URL(c.req.raw.url).pathname);
  if (user.tenantId && requirements) {
    const repository = new D1RoleRepository(c.env.DB);
    const allGrants = await repository.listOperationsForUser(user.tenantId, user.id);
    const grants = requirements.flatMap((requirement) => operationGrantsFor(allGrants, requirement.operation));
    if (grants.some((grant) => grant.visibility === "tenant")) return clientTenantId === user.tenantId;
    if (
      grants.some((grant) => grant.visibility === "viewable-organizations") &&
      clientTenantId === user.tenantId &&
      (await organizationVisible(c, user, clientId))
    )
      return true;
    if (
      grants.length > 0 &&
      !(await Promise.all(requirements.map((requirement) => legacyScopeApplies(c, user, requirement.operation))).then((values) => values.some(Boolean)))
    )
      return false;
  }
  return (
    checkUserClientAccess({ user, clientTenantId, viewableClientIds: await new D1UserClientRepository(c.env.DB).listClientIdsForUser(user.id), clientId }) ===
    "allowed"
  );
};
const viewableOrganizationClientIds = async (c: { env: Env }, user: User) => {
  if (!user.tenantId) return [];
  const rows = await c.env.DB.prepare(
    "SELECT c.id FROM clients c JOIN organizations o ON o.client_id=c.id JOIN organization_view_grants g ON g.organization_id=o.id WHERE c.tenant_id=? AND g.user_id=?",
  )
    .bind(user.tenantId, user.id)
    .all<{ id: string }>();
  return rows.results.map((row) => row.id);
};
const viewableClientIds = async (c: { req: { raw: Request }; env: Env; get(name: "user"): User | null } & ClientCompanyScopeContext) => {
  const clientCompanyScope = c.get("clientCompanyScope");
  if (clientCompanyScope?.kind === "client") return clientCompanyScope.clientId === null ? [] : [clientCompanyScope.clientId];
  const requested = new URL(c.req.raw.url).searchParams.get("clientId");
  if (requested) return [requested];
  const user = currentUser(c);
  if (!user) return [];
  if (user.role === "SuperAdmin" || user.role === "Owner") {
    const rows = await c.env.DB.prepare(`SELECT id FROM clients${user.role === "Owner" ? " WHERE tenant_id=?" : ""}`)
      .bind(...(user.role === "Owner" ? [user.tenantId] : []))
      .all<{ id: string }>();
    return rows.results.map((row) => row.id);
  }
  const requirements = routeRequirements(c.req.raw.method, new URL(c.req.raw.url).pathname);
  if (user.tenantId && requirements) {
    const allGrants = await new D1RoleRepository(c.env.DB).listOperationsForUser(user.tenantId, user.id);
    const grants = requirements.flatMap((requirement) => operationGrantsFor(allGrants, requirement.operation));
    if (grants.some((grant) => grant.visibility === "tenant")) {
      const rows = await c.env.DB.prepare("SELECT id FROM clients WHERE tenant_id=?").bind(user.tenantId).all<{ id: string }>();
      return rows.results.map((row) => row.id);
    }
    const ids: string[] = [];
    if (grants.some((grant) => grant.visibility === "viewable-organizations")) ids.push(...(await viewableOrganizationClientIds(c, user)));
    if (
      grants.length === 0 ||
      (await Promise.all(requirements.map((requirement) => legacyScopeApplies(c, user, requirement.operation))).then((values) => values.some(Boolean)))
    )
      ids.push(...(await new D1UserClientRepository(c.env.DB).listClientIdsForUser(user.id)));
    return [...new Set(ids)];
  }
  return new D1UserClientRepository(c.env.DB).listClientIdsForUser(user.id);
};
const actorHasPermissionScopes = async (c: { env: Env; get(name: "user"): User | null }, requiredScopes: readonly PermissionScope[]) => {
  const user = currentUser(c);
  if (!user || user.role === "SuperAdmin" || user.role === "Owner") return true;
  const grantedScopes = user.tenantId ? await new D1RoleRepository(c.env.DB).listScopesForUser(user.tenantId, user.id) : [];
  return checkPermissionScopes({ grantedScopes, requiredScopes }) === "allowed";
};
type RoleOperationRouteRequirement = { operation: RoleOperation; visibility: RoleOperationVisibility };
const ROLE_OPERATION_ROUTE_TABLE: readonly {
  requirements: readonly RoleOperationRouteRequirement[];
  methods: readonly string[];
  matches: (path: string) => boolean;
}[] = [
  {
    requirements: [{ operation: "role-manage", visibility: "viewable-organizations" }],
    methods: ["PUT"],
    matches: (path) => /^\/api\/users\/[^/]+\/roles$/.test(path),
  },
  {
    requirements: [{ operation: "role-manage", visibility: "viewable-organizations" }],
    methods: ["GET"],
    matches: (path) => path === "/api/roles" || path.startsWith("/api/roles/"),
  },
  {
    requirements: [{ operation: "role-manage", visibility: "tenant" }],
    methods: ["POST", "PUT", "DELETE"],
    matches: (path) => path === "/api/roles" || path.startsWith("/api/roles/"),
  },
  {
    requirements: [{ operation: "user-manage", visibility: "tenant" }],
    methods: ["POST"],
    matches: (path) => path === "/api/users/import",
  },
  {
    requirements: [{ operation: "organization-manage", visibility: "tenant" }],
    methods: ["POST"],
    matches: (path) => path === "/api/organizations/import",
  },
  {
    requirements: [{ operation: "client-and-employee-register", visibility: "viewable-organizations" }],
    methods: ["POST"],
    matches: (path) => path === "/api/clients/import",
  },
  {
    requirements: [{ operation: "user-manage", visibility: "viewable-organizations" }],
    methods: ["PUT"],
    matches: (path) => /^\/api\/users\/[^/]+\/(organization(s|-views)|clients)$/.test(path),
  },
  {
    requirements: [{ operation: "organization-manage", visibility: "viewable-organizations" }],
    methods: ["GET", "POST", "PUT", "DELETE"],
    matches: (path) => path === "/api/organizations" || path.startsWith("/api/organizations/"),
  },
  {
    requirements: [{ operation: "user-manage", visibility: "viewable-organizations" }],
    methods: ["GET", "POST", "PUT", "DELETE"],
    matches: (path) => path === "/api/users" || path.startsWith("/api/users/"),
  },
  {
    requirements: [{ operation: "consultation-view", visibility: "viewable-organizations" }],
    methods: ["GET"],
    matches: (path) => path === "/api/consultations" || path.startsWith("/api/consultations/"),
  },
  {
    requirements: [{ operation: "answer-approve-reply", visibility: "viewable-organizations" }],
    methods: ["POST"],
    matches: (path) => path.endsWith("/approve"),
  },
  {
    requirements: [{ operation: "answer-draft-edit", visibility: "viewable-organizations" }],
    methods: ["POST", "PUT", "PATCH"],
    matches: (path) => path === "/api/consultations" || path.startsWith("/api/consultations/"),
  },
  {
    requirements: [{ operation: "client-and-employee-register", visibility: "viewable-organizations" }],
    methods: ["POST", "PUT", "GET"],
    matches: (path) => path === "/api/consents" || path === "/api/employee-events",
  },
  {
    requirements: [{ operation: "client-and-employee-register", visibility: "viewable-organizations" }],
    methods: ["GET"],
    matches: (path) => path === "/api/employees",
  },
  {
    requirements: [{ operation: "procedure-approve", visibility: "viewable-organizations" }],
    methods: ["POST"],
    matches: (path) => path === "/api/procedures/bulk-approve",
  },
  {
    requirements: [{ operation: "procedure-draft-edit", visibility: "viewable-organizations" }],
    methods: ["PUT"],
    matches: (path) => /^\/api\/procedures\/[^/]+\/draft$/.test(path),
  },
  {
    requirements: [{ operation: "evidence-register", visibility: "viewable-organizations" }],
    methods: ["POST"],
    matches: (path) => path === "/api/evidence-materials",
  },
  {
    requirements: [{ operation: "ai-usage-record-view", visibility: "viewable-organizations" }],
    methods: ["GET"],
    matches: (path) => path === "/api/ai-usage-records",
  },
  {
    requirements: [
      { operation: "procedure-draft-edit", visibility: "viewable-organizations" },
      { operation: "procedure-approve", visibility: "viewable-organizations" },
    ],
    methods: ["GET", "POST", "PUT", "PATCH"],
    matches: (path) => path === "/api/procedures" || path.startsWith("/api/procedures/"),
  },
  {
    requirements: [{ operation: "subsidy-candidate-view-update", visibility: "viewable-organizations" }],
    methods: ["GET", "POST", "PUT", "PATCH"],
    matches: (path) => path.startsWith("/api/grant-candidates"),
  },
];
const routeRequirements = (method: string, path: string): readonly RoleOperationRouteRequirement[] | null =>
  ROLE_OPERATION_ROUTE_TABLE.find((route) => route.methods.includes(method) && route.matches(path))?.requirements ?? null;
const organizationVisible = async (c: { env: Env }, user: User, clientId: string) => {
  if (!user.tenantId) return false;
  const row = await c.env.DB.prepare("SELECT id FROM organizations WHERE tenant_id=? AND kind='client' AND client_id=?")
    .bind(user.tenantId, clientId)
    .first<{ id: string }>();
  if (!row) return false;
  const grant = await c.env.DB.prepare("SELECT 1 AS found FROM organization_view_grants WHERE user_id=? AND organization_id=?")
    .bind(user.id, row.id)
    .first<{ found: number }>();
  return grant !== null;
};
const userVisibleToActor = async (c: { env: Env }, actor: User, targetUserId: string) => {
  return new D1OrganizationRepository(c.env.DB).isUserVisibleToActor(actor.id, targetUserId);
};
const routeScope = (_method: string, path: string): PermissionScope | null => {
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
const routePattern = (method: string, path: string) => {
  if (path === "/api/clients/import") return `${method} ${path}`;
  if (path === "/api/organizations/import") return `${method} ${path}`;
  if (/^\/api\/organizations\/[^/]+$/.test(path)) return `${method} /api/organizations/:id`;
  if (/^\/api\/users\/[^/]+\/organizations$/.test(path)) return `${method} /api/users/:id/organizations`;
  if (/^\/api\/users\/[^/]+\/organization-views$/.test(path)) return `${method} /api/users/:id/organization-views`;
  if (/^\/api\/roles\/[^/]+$/.test(path)) return `${method} /api/roles/:id`;
  if (/^\/api\/users\/[^/]+\/roles$/.test(path)) return `${method} /api/users/:id/roles`;
  if (/^\/api\/users\/[^/]+\/clients$/.test(path)) return `${method} /api/users/:id/clients`;
  if (/^\/api\/procedures\/[^/]+\/draft$/.test(path)) return `${method} /api/procedures/:id/draft`;
  if (/^\/api\/consultations\/[^/]+$/.test(path)) return `${method} /api/consultations/:id`;
  if (/^\/api\/consultations\/[^/]+\/approve$/.test(path)) return `${method} /api/consultations/:id/approve`;
  if (/^\/api\/consultations\/[^/]+\/review-request$/.test(path)) return `${method} /api/consultations/:id/review-request`;
  return `${method} ${path}`;
};
app.use("/*", async (c, next) => {
  const bodyRejection = await requestBodySizeRejection(c.req.raw);
  if (bodyRejection) return bodyRejection;
  if (isTenantAuthEnabled(c.env)) {
    const attemptRejection = await credentialAttemptRejection(c.req.raw, {
      env: c.env,
      bindings: {
        LOGIN_PAIR_RATE_LIMITER: c.env.LOGIN_PAIR_RATE_LIMITER,
        LOGIN_IP_RATE_LIMITER: c.env.LOGIN_IP_RATE_LIMITER,
        SSO_START_IP_RATE_LIMITER: c.env.SSO_START_IP_RATE_LIMITER,
      },
    });
    if (attemptRejection) return attemptRejection;
  }
  if (isTenantAuthEnabled(c.env)) {
    const path = new URL(c.req.url).pathname;
    if (path === "/health" || path === "/api/notice" || (path.startsWith("/api/auth/") && path !== "/api/auth/me")) {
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
});
app.use("/*", async (c, next) => {
  if (!isTenantAuthEnabled(c.env)) return next();
  const path = new URL(c.req.url).pathname;
  if ((path.startsWith("/api/auth/") && path !== "/api/auth/me") || path === "/health" || path === "/api/notice") return next();
  const clientCompanyScope = c.get("clientCompanyScope");
  const isClientCompanyRoute = clientCompanyScope?.kind === "client";
  if (isClientCompanyRoute && !isClientCompanyUserRouteAllowed(c.req.method, path)) return jsonError("forbidden", 403);
  const user = currentUser(c);
  const scope = routeScope(c.req.method, path);
  const operation = routeRequirements(c.req.method, path);
  if (user && user.role !== "Owner" && (path === "/api/tenant/settings" || path === "/api/tenant/sso-connection" || path === "/api/tenant/data-export"))
    return jsonError("forbidden", 403);
  if (scope && user && !isClientCompanyRoute) {
    if (user.role === "SuperAdmin" && ["consultation", "procedure", "grant", "client"].includes(scope)) return jsonError("forbidden", 403);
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
    const legacyAllowed = scope === null || checkPermissionScope({ user, grantedScopes: granted, requiredScope: scope }) === "allowed";
    if (!operationAllowed && !legacyAllowed) return jsonError("forbidden", 403);
  }
  await next();
  if (user?.tenantId && ["POST", "PUT", "PATCH", "DELETE"].includes(c.req.method) && c.res.status >= 200 && c.res.status < 300) {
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
  const kind = c.get("clientCompanyScope")?.kind === "client" ? "client" : "office";
  return c.json({ user: { kind } });
});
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
app.post("/api/consultations", async (c) => {
  const input = await readJson<{ clientId: string; subject: string; body: string }>(c.req.raw);
  if (
    !input ||
    typeof input.clientId !== "string" ||
    typeof input.subject !== "string" ||
    !input.subject.trim() ||
    typeof input.body !== "string" ||
    !input.body.trim()
  )
    return jsonError("invalid_request", 400);
  if (!(await tenantPermitted(c, input.clientId))) return jsonError("forbidden", 403);
  const repository = consultationRepository(c.env);
  const result = await consultationCreate(input, {
    repository,
    evidence: repository,
    budget: repository as ConsultationCreatePorts["budget"],
    consent: consentRepository(c.env),
    generator: generator(c.env) as ConsultationCreatePorts["generator"],
    articleProposer: articleProposer(c.env),
    createId: id,
    timestamp: now,
    noticeVersion: notice.noticeVersion,
    modelEvaluationRecord: MODEL_EVALUATION_RECORD,
  });
  if (result.outcome === "consent_required") return jsonError("consent_required", 403);
  if (result.outcome === "input_too_long") return jsonError("input_too_long", 400);
  const response = {
    consultationId: result.consultationId,
    evidenceIds: result.evidenceIds,
    disposition: result.disposition,
    reasons: result.reasons,
  };
  if (result.reasons.includes("ai_budget_exhausted") && result.dailyUsageAbove99Percent) return c.json(response, 429);
  const citations = result.citations;
  return c.json({
    consultationId: result.consultationId,
    ...(result.disposition === "auto_answered"
      ? { answer: { ...(c.get("clientCompanyScope")?.kind === "client" ? {} : { body: result.answer.body }), confidence: result.answer.confidence, citations } }
      : {}),
    evidenceIds: result.evidenceIds,
    disposition: result.disposition,
    reasons: result.reasons,
    label: result.disposition === "auto_answered" ? "AI による回答" : undefined,
  });
});
app.get("/api/consultations", async (c) => {
  const clientId = effectiveClientId(c.req.raw, c.env);
  if (isTenantAuthEnabled(c.env) && !clientId) {
    const consultations = (
      await Promise.all(
        (
          await viewableClientIds(c)
        ).map((id) => consultationList({ clientId: id, status: c.req.query("status") ?? null }, { repository: consultationRepository(c.env) })),
      )
    ).flatMap((result) => result.consultations);
    return c.json({ consultations: consultations.map(mapConsultation) });
  }
  if (!clientId) return jsonError("client_id_required", 400);
  if (!(await tenantPermitted(c, clientId))) return jsonError("forbidden", 403);
  const result = await consultationList({ clientId, status: c.req.query("status") ?? null }, { repository: consultationRepository(c.env) });
  return c.json({ consultations: result.consultations.map(mapConsultation) });
});
app.get("/api/consultations/:id", async (c) => {
  const result = await consultationFind({ id: c.req.param("id") }, { repository: consultationRepository(c.env) });
  if (result.outcome === "not_found" || !result.consultation) return jsonError("not found", 404);
  const clientId =
    effectiveClientId(c.req.raw, c.env) ??
    ownClientIdOf(c) ??
    (principal(c.req.raw, c.env)?.role === "office" && result.answer ? result.consultation.clientId : null);
  if (!clientId) return jsonError("client_id_required", 400);
  if (!(await tenantPermitted(c, clientId)) || result.consultation.clientId !== clientId) return jsonError("forbidden", 403);
  const citations = result.citations;
  const approved = result.consultation.status === "replied" || (result.answer?.approvedBy !== null && result.answer?.approvedBy !== undefined);
  return c.json({
    consultation: {
      id: result.consultation.id,
      clientId: result.consultation.clientId,
      subject: result.consultation.subject,
      status: result.consultation.status,
      createdAt: result.consultation.createdAt,
      updatedAt: result.consultation.updatedAt,
      disposition: result.consultation.disposition ?? result.answer?.disposition,
      reasons: result.consultation.reasons ?? [],
      ...(result.answer?.disposition === "auto_answered" && !approved && !ownClientIdOf(c)
        ? { answer: { body: result.answer.body, confidence: result.answer.confidence, citations } }
        : approved && (!ownClientIdOf(c) || !!result.answer?.approvedBy)
          ? { answer: result.answer?.body }
          : {}),
      approvedBy: result.answer?.approvedBy ?? null,
      ...(result.answer?.disposition === "auto_answered" ? { label: "AI による回答" } : {}),
    },
  });
});
app.post("/api/consultations/:id/approve", async (c) => {
  const scope = effectiveClientId(c.req.raw, c.env);
  if (!isOffice(c)) return jsonError("forbidden", 403);
  if (!scope) return jsonError("client_id_required", 400);
  if (isTenantAuthEnabled(c.env) && !(await tenantPermitted(c, scope))) return jsonError("forbidden", 403);
  const result = await consultationApprove(
    { consultationId: c.req.param("id"), clientId: scope, timestamp: now() },
    { repository: consultationRepository(c.env) },
  );
  if (result.outcome === "not_found") return jsonError("not found", 404);
  if (result.outcome === "forbidden") return jsonError("forbidden", 403);
  return c.json({ consultationId: result.consultationId, status: "replied" });
});
app.post("/api/consultations/:id/review-request", async (c) => {
  const clientId = effectiveClientId(c.req.raw, c.env);
  if (!clientId || !(await tenantPermitted(c, clientId))) return jsonError("forbidden", 403);
  const result = await consultationReviewRequest(
    { consultationId: c.req.param("id"), clientId, timestamp: now() },
    { repository: consultationRepository(c.env), consent: consentRepository(c.env), noticeVersion: notice.noticeVersion },
  );
  if (result.outcome === "not_found") return jsonError("not found", 404);
  if (result.outcome === "forbidden") return jsonError("forbidden", 403);
  if (result.outcome === "consent_required") return jsonError("consent_required", 403);
  return c.json({ id: result.consultationId, status: "review_requested" });
});
app.post("/api/consents", async (c) => {
  const input = await readJson<{ clientId: string; noticeVersion: string; consentedBy: string }>(c.req.raw);
  if (
    !input ||
    typeof input.clientId !== "string" ||
    !input.clientId ||
    typeof input.noticeVersion !== "string" ||
    !input.noticeVersion ||
    typeof input.consentedBy !== "string" ||
    !input.consentedBy
  )
    return jsonError("invalid_request", 400);
  if (
    isTenantAuthEnabled(c.env)
      ? !(await tenantPermitted(c, input.clientId))
      : (() => {
          const authenticatedPrincipal = principal(c.req.raw, c.env);
          return !authenticatedPrincipal || (authenticatedPrincipal.role === "client" && authenticatedPrincipal.clientId !== input.clientId);
        })()
  )
    return jsonError("forbidden", 403);
  const record = await consentRecord({ ...input, consentedAt: now() }, { repository: consentRepository(c.env) });
  return c.json(record.record, 201);
});
app.get("/api/consents", async (c) => {
  const clientId = effectiveClientId(c.req.raw, c.env);
  if (!clientId || !(await tenantPermitted(c, clientId))) return jsonError("forbidden", 403);
  const result = await consentFind({ clientId }, { repository: consentRepository(c.env) });
  return result.outcome === "not_found" ? jsonError("consent_not_found", 404) : c.json(result.record);
});
app.post("/api/employee-events", async (c) => {
  const input = await readJson<{ clientId: string; kind: "join" | "leave"; leaveDate?: string; procedureCaseId?: string; employee: Record<string, unknown> }>(
    c.req.raw,
  );
  if (
    !input ||
    typeof input.clientId !== "string" ||
    (input.kind !== "join" && input.kind !== "leave") ||
    (input.procedureCaseId !== undefined && (typeof input.procedureCaseId !== "string" || !input.procedureCaseId)) ||
    !input.employee ||
    typeof input.employee !== "object" ||
    Object.keys(input.employee).length === 0
  )
    return jsonError("invalid_request", 400);
  if (input.kind === "leave" && (!input.leaveDate || !/^\d{4}-\d{2}-\d{2}$/.test(input.leaveDate) || typeof input.employee.applicableInsurance !== "string"))
    return jsonError("invalid_request", 400);
  if (!(await tenantPermitted(c, input.clientId))) return jsonError("forbidden", 403);
  const result = await procedureCreateFromEmployeeEvent(input, {
    repository: procedureRepository(c.env),
    consent: consentRepository(c.env),
    createId: id,
    timestamp: now,
    noticeVersion: notice.noticeVersion,
  });
  if (result.outcome === "consent_required") return jsonError("consent_required", 403);
  if (result.outcome === "invalid_procedure_case") return jsonError("invalid_procedure_case", 400);
  if (result.outcome === "collecting_info")
    return c.json({ procedureCaseId: result.procedureCaseId, status: "collecting_info", missingFields: result.missingFields, questions: result.questions });
  if (result.outcome === "created")
    return c.json({
      procedureCaseId: result.procedureCaseId,
      status: "drafted",
      deadlineOn: result.deadlineOn,
      premiumBreakdown: result.premiumBreakdown,
      draftId: result.draftId,
      missingFields: result.missingFields,
    });
  if (result.outcome === "invalid_hired_on") return jsonError("invalid_hired_on", 400);
  if (result.outcome === "unsupported_monthly_remuneration") return jsonError("unsupported_monthly_remuneration", 400);
  return c.json(result);
});
app.get("/api/procedures", async (c) => {
  const clientId = effectiveClientId(c.req.raw, c.env);
  if (isTenantAuthEnabled(c.env) && !clientId) {
    const procedures = (await Promise.all((await viewableClientIds(c)).map((id) => procedureRepository(c.env).list(id, c.req.query("status") ?? null)))).flat();
    return c.json({ procedures: procedures.map(mapProcedure) });
  }
  if (!clientId) return jsonError("client_id_required", 400);
  if (!(await tenantPermitted(c, clientId))) return jsonError("forbidden", 403);
  const rows = await procedureRepository(c.env).list(clientId, c.req.query("status") ?? null);
  return c.json({ procedures: rows.map(mapProcedure) });
});
app.get("/api/employees", async (c) => {
  const clientId = effectiveClientId(c.req.raw, c.env) ?? ownClientIdOf(c);
  if (isTenantAuthEnabled(c.env) && !clientId) {
    const result = await employeeList({ clientIds: await viewableClientIds(c) }, { repository: employeeRepository(c.env) });
    return c.json({ employees: result.employees });
  }
  if (!clientId) return jsonError("client_id_required", 400);
  if (!(await tenantPermitted(c, clientId))) return jsonError("forbidden", 403);
  const result = await employeeList({ clientIds: [clientId] }, { repository: employeeRepository(c.env) });
  return c.json({ employees: result.employees });
});
app.get("/api/procedures/:id", async (c) => {
  const clientId = effectiveClientId(c.req.raw, c.env) ?? ownClientIdOf(c);
  if (!clientId) return jsonError("client_id_required", 400);
  const repository = procedureRepository(c.env);
  const row = await repository.find(c.req.param("id"));
  if (!row) return jsonError("not found", 404);
  if (row.clientId !== clientId || !(await tenantPermitted(c, row.clientId))) return jsonError("forbidden", 403);
  const deadline = await repository.findDeadline(c.req.param("id"));
  const draft = await repository.findDraft(c.req.param("id"));
  return c.json({ procedureCase: mapProcedure(row), deadline, draft });
});
app.post("/api/procedures/bulk-approve", async (c) => {
  const scope = effectiveClientId(c.req.raw, c.env);
  if (!isOffice(c) || !scope) return jsonError("client_id_required", 400);
  const input = await readJson<{ procedureCaseIds: string[] }>(c.req.raw);
  if (!input || !Array.isArray(input.procedureCaseIds)) return jsonError("invalid_request", 400);
  if (isTenantAuthEnabled(c.env) && !(await tenantPermitted(c, scope))) return jsonError("forbidden", 403);
  const result = await procedureBulkApprove(
    { procedureCaseIds: input.procedureCaseIds, clientId: scope, timestamp: now() },
    { repository: procedureRepository(c.env) },
  );
  return result.outcome === "partial_failure"
    ? c.json({ error: "bulk_approve_partial_failure", results: result.results }, 500)
    : c.json({ results: result.results });
});
app.put("/api/procedures/:id/draft", async (c) => {
  const user = currentUser(c);
  if (!user?.tenantId) return jsonError("forbidden", 403);
  const procedure = await procedureRepository(c.env).find(c.req.param("id"));
  if (!procedure) return jsonError("not found", 404);
  if (!(await tenantPermitted(c, procedure.clientId))) return jsonError("forbidden", 403);
  const result = await procedureDraftEdit(
    { procedureCaseId: procedure.id, body: await readJson<unknown>(c.req.raw), editedBy: user.id, editedAt: now() },
    { repository: procedureRepository(c.env) },
  );
  if (!result.ok) {
    if (result.error === "missing_required_fields") return c.json({ error: result.error, missingFields: result.missingFields }, 400);
    return jsonError(result.error, result.error === "not_found" ? 404 : result.error === "not_editable" ? 409 : 400);
  }
  return c.json({
    procedureCaseId: procedure.id,
    draft: { status: result.draft.status, editedBy: result.draft.editedBy, editedAt: result.draft.editedAt },
    deadlineOn: result.deadlineOn,
  });
});
app.post("/api/evidence-materials", async (c) => {
  const user = currentUser(c);
  if (!user?.tenantId || user.role === "SuperAdmin") return jsonError("forbidden", 403);
  const input = parseEvidenceMaterialInput(await readJson<unknown>(c.req.raw));
  if (!input) return jsonError("invalid_request", 400);
  const permitted =
    input.clientId === null
      ? user.role === "Owner" ||
        operationGrantsFor(await new D1RoleRepository(c.env.DB).listOperationsForUser(user.tenantId, user.id), "evidence-register").some(
          (grant) => grant.visibility === "tenant",
        )
      : await tenantPermitted(c, input.clientId);
  if (!permitted) return jsonError("forbidden", 403);
  const { tenantId: _tenantId, ...evidenceMaterial } = await evidenceMaterialRegister(
    { ...input, tenantId: user.tenantId, registeredBy: user.id },
    { repository: new D1EvidenceMaterialRepository(c.env.DB), createId: id, timestamp: now() },
  );
  return c.json({ evidenceMaterial }, 201);
});
app.get("/api/ai-usage-records", async (c) => {
  const user = currentUser(c);
  if (!user?.tenantId || user.role === "SuperAdmin") return jsonError("forbidden", 403);
  const grants =
    user.role === "Owner" ? [] : operationGrantsFor(await new D1RoleRepository(c.env.DB).listOperationsForUser(user.tenantId, user.id), "ai-usage-record-view");
  if (user.role !== "Owner" && grants.length === 0) return jsonError("forbidden", 403);
  const seesTenant = user.role === "Owner" || grants.some((grant) => grant.visibility === "tenant");
  const limitValue = c.req.query("limit");
  const offsetValue = c.req.query("offset");
  const result = await aiUsageRecordList(
    {
      tenantId: user.tenantId,
      clientIds: seesTenant ? null : await viewableOrganizationClientIds(c, user),
      limit: limitValue === undefined ? 50 : Number(limitValue),
      offset: offsetValue === undefined ? 0 : Number(offsetValue),
    },
    { repository: new D1AiUsageRecordRepository(c.env.DB) },
  );
  if (!result.ok) return jsonError(result.error, 400);
  return c.json({ aiUsageRecords: result.records });
});
app.post("/api/grant-candidates/generate", async (c) => {
  if (!isOffice(c)) return jsonError("forbidden", 403);
  const input = await readJson<{ clientId: string }>(c.req.raw);
  if (!input || typeof input.clientId !== "string" || !input.clientId) return jsonError("invalid_request", 400);
  if (isTenantAuthEnabled(c.env) && !(await tenantPermitted(c, input.clientId))) return jsonError("forbidden", 403);
  const result = await grantCandidateGenerate({ clientId: input.clientId, createdAt: now() }, { repository: new D1GrantCandidateRepository(c.env.DB) });
  return c.json({ candidates: result.candidates.map(mapGrantCandidate) });
});
app.get("/api/grant-candidates", async (c) => {
  const clientId = effectiveClientId(c.req.raw, c.env);
  if (isTenantAuthEnabled(c.env) && !clientId) {
    const candidates = (
      await Promise.all(
        (await viewableClientIds(c)).map((id) => grantCandidateList({ clientId: id }, { repository: new D1GrantCandidateRepository(c.env.DB) })),
      )
    ).flatMap((result) => result.candidates);
    return c.json({ candidates: candidates.map(mapGrantCandidate) });
  }
  if (!clientId) return jsonError("client_id_required", 400);
  if (!(await tenantPermitted(c, clientId))) return jsonError("forbidden", 403);
  const result = await grantCandidateList({ clientId }, { repository: new D1GrantCandidateRepository(c.env.DB) });
  return c.json({ candidates: result.candidates.map(mapGrantCandidate) });
});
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
type TypedResponse = Omit<Response, "json"> & { json(): Promise<{ disposition?: string } & Record<string, unknown>> };
const worker = Object.assign(app, {
  scheduled: async (_event: ScheduledEvent, environment: Env) => {
    await sweepDeletableTenantData(
      { now: new Date().toISOString(), enabled: isTenantAuthEnabled(environment) },
      { tenantDataRepository: new D1TenantDataRepository(environment.DB) },
    );
  },
});
export default worker as unknown as {
  routes: typeof app.routes;
  fetch: typeof app.fetch;
  request: (...arguments_: Parameters<typeof app.request>) => Promise<TypedResponse>;
  scheduled: (event: { scheduledTime: number; cron: string }, environment: Env) => Promise<void>;
};
