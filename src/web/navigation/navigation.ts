import type { RoleOperation, RoleOperationGrant } from "../../domain/role/role-operation";

export const adminCollections = [
  { key: "consultations", label: "相談", path: "/admin/consultations" },
  { key: "procedures", label: "手続き", path: "/admin/procedures" },
  { key: "clients", label: "顧問先", path: "/admin/clients" },
  { key: "subsidies", label: "助成金候補", path: "/admin/subsidies" },
  { key: "evidence", label: "根拠", path: "/admin/evidence" },
] as const;

export const portalItems = [
  { key: "consultations", label: "相談", path: "/portal/consultations" },
  { key: "employees", label: "従業員", path: "/portal/employees" },
  { key: "procedures", label: "手続き", path: "/portal/procedures" },
] as const;

export const SUPER_ADMIN_ONLY = "super-admin";
export const OWNER_ONLY = "owner";

export type NavigationItem = { key: string; label: string; path: string; operations: readonly RoleOperation[] | typeof SUPER_ADMIN_ONLY | typeof OWNER_ONLY };

export const practiceNavigationItems: readonly NavigationItem[] = [
  { key: "consultations", label: "相談", path: "/admin/consultations", operations: ["consultation-view"] },
  { key: "procedures", label: "手続き", path: "/admin/procedures", operations: ["procedure-draft-edit", "procedure-approve"] },
  { key: "clients", label: "顧問先", path: "/admin/clients", operations: ["client-and-employee-register"] },
  { key: "subsidies", label: "助成金候補", path: "/admin/subsidies", operations: ["subsidy-candidate-view-update"] },
  { key: "evidence", label: "根拠", path: "/admin/evidence", operations: ["consultation-view", "evidence-register"] },
];

export const managementNavigationItems: readonly NavigationItem[] = [
  { key: "users", label: "ユーザー", path: "/manage/users", operations: ["user-manage", "role-manage", "organization-manage"] },
  { key: "organizations", label: "組織", path: "/manage/organizations", operations: ["organization-manage"] },
  { key: "roles", label: "ロールと権限", path: "/manage/roles", operations: ["role-manage"] },
  { key: "organization-access", label: "閲覧できる組織", path: "/manage/organization-access", operations: ["organization-manage", "user-manage"] },
  { key: "agent-runs", label: "AI 利用記録", path: "/manage/agent-runs", operations: ["ai-usage-record-view"] },
  { key: "settings", label: "設定", path: "/manage/settings", operations: OWNER_ONLY },
  { key: "tenants", label: "テナント", path: "/manage/tenants", operations: SUPER_ADMIN_ONLY },
];

export type NavigationPrincipal = { role: "SuperAdmin" | "Owner" | null; operations: readonly RoleOperationGrant[] };

export function toNavigationPrincipal(body: unknown): NavigationPrincipal | null {
  if (typeof body !== "object" || body === null || !("role" in body) || !("operations" in body) || !Array.isArray(body.operations)) return null;
  const role = body.role === "SuperAdmin" || body.role === "Owner" ? body.role : null;
  return { role, operations: body.operations as RoleOperationGrant[] };
}

export function canSeeNavigationItem(item: NavigationItem, principal: NavigationPrincipal): boolean {
  if (principal.role === "SuperAdmin") return item.operations === SUPER_ADMIN_ONLY;
  if (item.operations === SUPER_ADMIN_ONLY) return false;
  if (principal.role === "Owner") return true;
  if (item.operations === OWNER_ONLY) return false;
  return principal.operations.some((grant) => (item.operations as readonly RoleOperation[]).includes(grant.operation));
}

export function visibleNavigationItems(items: readonly NavigationItem[], principal: NavigationPrincipal): NavigationItem[] {
  return items.filter((item) => canSeeNavigationItem(item, principal));
}

export function navigationItemForPath(path: string): NavigationItem | null {
  return [...practiceNavigationItems, ...managementNavigationItems].find((item) => path === item.path || path.startsWith(`${item.path}/`)) ?? null;
}

export function firstVisibleItem(principal: NavigationPrincipal): NavigationItem | null {
  return visibleNavigationItems(practiceNavigationItems, principal)[0] ?? visibleNavigationItems(managementNavigationItems, principal)[0] ?? null;
}
