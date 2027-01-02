import type { Hono } from "hono";
import { WebCryptoUserSessionTokenCodec } from "../adapter/crypto/WebCryptoUserSessionTokenCodec";
import { D1AgentRunRepository } from "../adapter/d1/D1AgentRunRepository";
import { D1ClientRepository } from "../adapter/d1/D1ClientRepository";
import { D1ConsentRepository } from "../adapter/d1/D1ConsentRepository";
import { D1ConsultationRepository } from "../adapter/d1/D1ConsultationRepository";
import { D1EmployeeRepository } from "../adapter/d1/D1EmployeeRepository";
import { D1EvidenceRepository } from "../adapter/d1/D1EvidenceRepository";
import { D1ProcedureRepository } from "../adapter/d1/D1ProcedureRepository";
import { D1RoleRepository } from "../adapter/d1/D1RoleRepository";
import { D1UserClientRepository } from "../adapter/d1/D1UserClientRepository";
import { D1UserRepository } from "../adapter/d1/D1UserRepository";
import { D1UserSessionRepository } from "../adapter/d1/D1UserSessionRepository";
import { D1WorkRuleRepository } from "../adapter/d1/D1WorkRuleRepository";
import { CURRENT_NOTICE_VERSION } from "../domain/consent/notice-version";
import { ROLE_OPERATION_LEGACY_SCOPES, type RoleOperation, type RoleOperationGrant, type RoleOperationVisibility } from "../domain/role/role-operation";
import { checkClientAccess, type Principal } from "../domain/tenant/assert-client-access";
import { checkTenantClientAccess } from "../domain/tenant/assert-tenant-client-access";
import { isTenantAuthEnabled } from "../domain/tenant/tenant-auth-flag";
import { checkUserClientAccess } from "../domain/user/check-user-client-access";
import type { ClientCompanyUserScope } from "../domain/user/client-company-user";
import type { User } from "../domain/user/user";
import { isWebScreensEnabled } from "./web-screens-flag";

export type Env = {
  DB: D1Database;
  AI: { run(model: string, input: unknown): Promise<unknown> };
  BASIC_AUTH_USERNAME?: string;
  BASIC_AUTH_PASSWORD?: string;
  CONSULTATION_GENERATOR?: string;
  ANTHROPIC_API_KEY?: string;
  ANTHROPIC_CONSULTATION_MODEL?: string;
  CLIENT_CREDENTIALS?: string;
  ASSETS: Fetcher;
  TENANT_AUTH_ENABLED?: string;
  WEB_SCREENS_ENABLED?: string;
  SSO_SECRET_KEY?: string;
  SES_REGION?: string;
  SES_ACCESS_KEY_ID?: string;
  SES_SECRET_ACCESS_KEY?: string;
  MAIL_FROM_ADDRESS?: string;
  OPERATOR_NOTIFICATION_ADDRESS?: string;
  CREDENTIAL_ATTEMPT_LIMIT?: string;
  LOGIN_PAIR_RATE_LIMITER?: { limit(options: { key: string }): Promise<{ success: boolean }> };
  LOGIN_IP_RATE_LIMITER?: { limit(options: { key: string }): Promise<{ success: boolean }> };
  SSO_START_IP_RATE_LIMITER?: { limit(options: { key: string }): Promise<{ success: boolean }> };
  PRODUCT_NAME?: string;
  PRICE_MONTHLY_TAX_INCLUDED_YEN?: string;
  PRICE_MONTHLY_TAX_EXCLUDED_YEN?: string;
  AI_ANSWER_MONTHLY_LIMIT?: string;
  USER_LIMIT?: string;
};

export type WorkerContext = { Bindings: Env; Variables: { user: User | null; clientCompanyScope: ClientCompanyUserScope | null } };
export type WorkerApp = Hono<WorkerContext>;

export const notice = {
  purpose: "労務相談への回答、入退社等の手続き案の作成、期限管理、根拠資料の表示およびAI品質評価のために利用します。",
  retention: "利用目的に必要な期間保存し、不要となったデータは削除します。",
  consent: "個人データを入力して送信する前に、利用目的と保存期間を確認し同意してください。",
  scope:
    "この試作では、架空データではなく、顧問先から提供された実際の個人データのみを、労務相談への回答案作成、入退社等の手続き案作成、期限管理、根拠資料の表示およびAI品質評価のために取り扱います。",
  noticeVersion: CURRENT_NOTICE_VERSION,
};

export const id = () => crypto.randomUUID();
export const now = () => new Date().toISOString();

export const jsonError = (message: string, status: 400 | 401 | 403 | 404 | 409 | 429 | 500) =>
  new Response(JSON.stringify({ error: message }), { status, headers: { "content-type": "application/json" } });

export const readJson = async <T>(request: Request): Promise<T | null> => {
  try {
    return (await request.json()) as T;
  } catch {
    return null;
  }
};

export function principal(request: Request, env: Env): Principal | null {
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

export const effectiveClientId = (request: Request, env: Env) =>
  principal(request, env)?.role === "client"
    ? (principal(request, env)?.clientId ?? null)
    : request.url.includes("clientId=")
      ? new URL(request.url).searchParams.get("clientId")
      : (request.headers.get("X-Client-Id") ?? null);

export const permitted = (request: Request, env: Env, clientId: string) => {
  const scope = request.headers.get("X-Client-Id");
  const authenticatedPrincipal = principal(request, env);
  return Boolean(authenticatedPrincipal && (!scope || scope === clientId) && checkClientAccess(authenticatedPrincipal, { clientId }) === "allowed");
};

export const parsePagination = (request: Request): { limit: number; offset: number } | null => {
  const parameters = new URL(request.url).searchParams;
  const limitValue = parameters.get("limit");
  const offsetValue = parameters.get("offset");
  const limit = limitValue === null ? 20 : Number(limitValue);
  const offset = offsetValue === null ? 0 : Number(offsetValue);
  return Number.isInteger(limit) && limit >= 1 && limit <= 100 && Number.isInteger(offset) && offset >= 0 ? { limit, offset } : null;
};

export const currentUser = (c: { get(name: "user"): User | null }) => c.get("user");

export const isOffice = (c: { env: Env; req: { raw: Request }; get(name: "user"): User | null }) =>
  isTenantAuthEnabled(c.env) ? currentUser(c) !== null : principal(c.req.raw, c.env)?.role === "office";

type ClientCompanyScopeContext = { get(name: "clientCompanyScope"): ClientCompanyUserScope | null };
export const ownClientIdOf = (c: ClientCompanyScopeContext) => {
  const scope = c.get("clientCompanyScope");
  return scope?.kind === "client" ? scope.clientId : null;
};

export const tenantPermitted = async (c: { req: { raw: Request }; env: Env; get(name: "user"): User | null } & ClientCompanyScopeContext, clientId: string) => {
  if (!isTenantAuthEnabled(c.env)) return permitted(c.req.raw, c.env, clientId);
  const user = currentUser(c);
  if (user === null) return false;
  const clientTenantId = await new D1ClientRepository(c.env.DB).findTenantIdByClientId(clientId);
  const scope = c.get("clientCompanyScope");
  if (scope?.kind === "client") return scope.clientId !== null && scope.clientId === clientId && clientTenantId === user.tenantId;
  if (checkTenantClientAccess(user, clientTenantId) !== "allowed") return false;
  if (user.role === "SuperAdmin") return false;
  if (user.role === "Owner") return true;
  const requirements = routeRequirements(c.req.raw.method, new URL(c.req.raw.url).pathname, isWebScreensEnabled(c.env));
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

export const viewableClientIds = async (c: { req: { raw: Request }; env: Env; get(name: "user"): User | null } & ClientCompanyScopeContext) => {
  const scope = c.get("clientCompanyScope");
  if (scope?.kind === "client") return scope.clientId === null ? [] : [scope.clientId];
  const viewable = await userViewableClientIds(c);
  const requested = new URL(c.req.raw.url).searchParams.get("clientId");
  return requested ? viewable.filter((clientId) => clientId === requested) : viewable;
};

const userViewableClientIds = async (c: { req: { raw: Request }; env: Env; get(name: "user"): User | null }) => {
  const user = currentUser(c);
  if (!user) return [];
  if (user.role === "SuperAdmin" || user.role === "Owner") return sessionViewableClientIds(c);
  const requirements = routeRequirements(c.req.raw.method, new URL(c.req.raw.url).pathname, isWebScreensEnabled(c.env));
  return requirements ? clientIdsGrantedBy(c, user, requirements) : sessionViewableClientIds(c);
};

export const clientListViewableClientIds = async (c: { env: Env; get(name: "user"): User | null }) => {
  const user = currentUser(c);
  if (!user) return [];
  if (user.role === "SuperAdmin" || user.role === "Owner") return sessionViewableClientIds(c);
  return clientIdsGrantedBy(c, user, [{ operation: "client-and-employee-register" }]);
};

const clientIdsGrantedBy = async (c: { env: Env; get(name: "user"): User | null }, user: User, requirements: readonly { operation: RoleOperation }[]) => {
  if (user.tenantId) {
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
  return sessionViewableClientIds(c);
};

export const operationGrantsFor = (grants: readonly RoleOperationGrant[], operation: RoleOperation) => grants.filter((grant) => grant.operation === operation);
const legacyScopeApplies = async (c: { env: Env }, user: User, operation: RoleOperation) => {
  if (!user.tenantId) return false;
  const scopes = await new D1RoleRepository(c.env.DB).listScopesForUser(user.tenantId, user.id);
  return scopes.some((scope) => ROLE_OPERATION_LEGACY_SCOPES[operation].includes(scope));
};
export const viewableOrganizationClientIds = async (c: { env: Env }, user: User) => {
  if (!user.tenantId) return [];
  const rows = await c.env.DB.prepare(
    "SELECT c.id FROM clients c JOIN organizations o ON o.client_id=c.id JOIN organization_view_grants g ON g.organization_id=o.id WHERE c.tenant_id=? AND g.user_id=?",
  )
    .bind(user.tenantId, user.id)
    .all<{ id: string }>();
  return rows.results.map((row) => row.id);
};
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
type RoleOperationRouteRequirement = { operation: RoleOperation; visibility: RoleOperationVisibility };
const ROLE_OPERATION_ROUTE_TABLE: readonly {
  requirements: readonly RoleOperationRouteRequirement[];
  methods: readonly string[];
  matches: (path: string) => boolean;
}[] = [
  {
    requirements: [
      { operation: "ai-usage-record-view", visibility: "tenant" },
      { operation: "ai-usage-record-view", visibility: "viewable-organizations" },
    ],
    methods: ["GET"],
    matches: (path) => path === "/api/agent-runs" || path.startsWith("/api/agent-runs/"),
  },
  {
    requirements: [
      { operation: "ai-usage-record-view", visibility: "tenant" },
      { operation: "ai-usage-record-view", visibility: "viewable-organizations" },
    ],
    methods: ["GET"],
    matches: (path) => path === "/api/ai-usage-records",
  },
  {
    requirements: [
      { operation: "evidence-register", visibility: "tenant" },
      { operation: "evidence-register", visibility: "viewable-organizations" },
    ],
    methods: ["POST"],
    matches: (path) => path === "/api/evidence-materials",
  },
  {
    requirements: [{ operation: "client-and-employee-register", visibility: "tenant" }],
    methods: ["POST"],
    matches: (path) => path === "/api/clients",
  },
  {
    requirements: [
      { operation: "client-and-employee-register", visibility: "tenant" },
      { operation: "client-and-employee-register", visibility: "viewable-organizations" },
    ],
    methods: ["PUT", "GET"],
    matches: (path) => /^\/api\/clients\/[^/]+$/.test(path) || /^\/api\/clients\/[^/]+\/work-rules$/.test(path) || path === "/api/employees",
  },
  {
    requirements: [
      { operation: "answer-draft-edit", visibility: "tenant" },
      { operation: "answer-draft-edit", visibility: "viewable-organizations" },
    ],
    methods: ["PUT"],
    matches: (path) => /^\/api\/consultations\/[^/]+\/answer$/.test(path),
  },
  {
    requirements: [
      { operation: "procedure-draft-edit", visibility: "tenant" },
      { operation: "procedure-draft-edit", visibility: "viewable-organizations" },
      { operation: "procedure-approve", visibility: "tenant" },
      { operation: "procedure-approve", visibility: "viewable-organizations" },
    ],
    methods: ["POST"],
    matches: (path) => /^\/api\/procedures\/[^/]+\/answer$/.test(path),
  },
  {
    requirements: [
      { operation: "consultation-view", visibility: "tenant" },
      { operation: "consultation-view", visibility: "viewable-organizations" },
    ],
    methods: ["GET"],
    matches: (path) => path === "/api/consultations" || /^\/api\/consultations\/[^/]+$/.test(path),
  },
  {
    requirements: [
      { operation: "procedure-draft-edit", visibility: "tenant" },
      { operation: "procedure-draft-edit", visibility: "viewable-organizations" },
      { operation: "procedure-approve", visibility: "tenant" },
      { operation: "procedure-approve", visibility: "viewable-organizations" },
    ],
    methods: ["GET"],
    matches: (path) => path === "/api/procedures" || /^\/api\/procedures\/[^/]+$/.test(path),
  },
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
    requirements: [
      { operation: "answer-draft-edit", visibility: "tenant" },
      { operation: "answer-draft-edit", visibility: "viewable-organizations" },
    ],
    methods: ["POST", "PUT", "PATCH"],
    matches: (path) => path === "/api/consultations" || path.startsWith("/api/consultations/"),
  },
  {
    requirements: [
      { operation: "client-and-employee-register", visibility: "tenant" },
      { operation: "client-and-employee-register", visibility: "viewable-organizations" },
    ],
    methods: ["POST", "PUT", "GET"],
    matches: (path) => path === "/api/consents" || path === "/api/employee-events",
  },
  {
    requirements: [{ operation: "procedure-approve", visibility: "viewable-organizations" }],
    methods: ["POST"],
    matches: (path) => path === "/api/procedures/bulk-approve",
  },
  {
    requirements: [
      { operation: "procedure-draft-edit", visibility: "tenant" },
      { operation: "procedure-draft-edit", visibility: "viewable-organizations" },
    ],
    methods: ["PUT"],
    matches: (path) => /^\/api\/procedures\/[^/]+\/draft$/.test(path),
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
const WEB_SCREENS_USER_LIST_ROUTE: (typeof ROLE_OPERATION_ROUTE_TABLE)[number] = {
  requirements: [
    { operation: "user-manage", visibility: "viewable-organizations" },
    { operation: "role-manage", visibility: "viewable-organizations" },
    { operation: "role-manage", visibility: "tenant" },
  ],
  methods: ["GET"],
  matches: (path) => path === "/api/users",
};
export const routeRequirements = (method: string, path: string, webScreensEnabled: boolean): readonly RoleOperationRouteRequirement[] | null =>
  (webScreensEnabled ? [WEB_SCREENS_USER_LIST_ROUTE, ...ROLE_OPERATION_ROUTE_TABLE] : ROLE_OPERATION_ROUTE_TABLE).find(
    (route) => route.methods.includes(method) && route.matches(path),
  )?.requirements ?? null;
export const sessionViewableClientIds = async (c: { env: Env; get(name: "user"): User | null }) => {
  const user = currentUser(c);
  if (!user) return [];
  if (user.role === "SuperAdmin" || user.role === "Owner") {
    const rows = await c.env.DB.prepare(`SELECT id FROM clients${user.role === "Owner" ? " WHERE tenant_id=?" : ""}`)
      .bind(...(user.role === "Owner" ? [user.tenantId] : []))
      .all<{ id: string }>();
    return rows.results.map((row) => row.id);
  }
  return new D1UserClientRepository(c.env.DB).listClientIdsForUser(user.id);
};

export const consultationRepository = (env: Env) => new D1ConsultationRepository(env.DB);
export const consentRepository = (env: Env) => new D1ConsentRepository(env.DB);
export const clientRepository = (env: Env) => new D1ClientRepository(env.DB);
export const employeeRepository = (env: Env) => new D1EmployeeRepository(env.DB);
export const evidenceRepository = (env: Env) => new D1EvidenceRepository(env.DB);
export const workRuleRepository = (env: Env) => new D1WorkRuleRepository(env.DB);
export const procedureRepository = (env: Env) => new D1ProcedureRepository(env.DB);
export const agentRunRepository = (env: Env) => new D1AgentRunRepository(env.DB);
export const userRepository = (env: Env) => new D1UserRepository(env.DB);
export const userSessionRepository = (env: Env) => new D1UserSessionRepository(env.DB);
export const userSessionTokenCodec = () => new WebCryptoUserSessionTokenCodec();
