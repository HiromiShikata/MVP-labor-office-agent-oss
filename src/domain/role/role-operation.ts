import type { PermissionScope } from "./permission-scope";

export const ROLE_OPERATIONS = [
  "consultation-view",
  "answer-draft-edit",
  "answer-approve-reply",
  "procedure-draft-edit",
  "procedure-approve",
  "client-and-employee-register",
  "evidence-register",
  "subsidy-candidate-view-update",
  "ai-usage-record-view",
  "user-manage",
  "organization-manage",
  "role-manage",
  "data-upload",
] as const;
export type RoleOperation = (typeof ROLE_OPERATIONS)[number];
export const ROLE_OPERATION_VISIBILITIES = ["tenant", "viewable-organizations"] as const;
export type RoleOperationVisibility = (typeof ROLE_OPERATION_VISIBILITIES)[number];
export type RoleOperationGrant = { operation: RoleOperation; visibility: RoleOperationVisibility };
export const isRoleOperation = (value: string): value is RoleOperation => (ROLE_OPERATIONS as readonly string[]).includes(value);
export const isRoleOperationVisibility = (value: string): value is RoleOperationVisibility =>
  (ROLE_OPERATION_VISIBILITIES as readonly string[]).includes(value);
export const ROLE_OPERATION_LEGACY_SCOPES: Readonly<Record<RoleOperation, readonly PermissionScope[]>> = {
  "consultation-view": ["consultation"],
  "answer-draft-edit": ["consultation"],
  "answer-approve-reply": ["consultation"],
  "procedure-draft-edit": ["procedure"],
  "procedure-approve": ["procedure"],
  "client-and-employee-register": ["client"],
  "evidence-register": ["grant"],
  "subsidy-candidate-view-update": ["grant"],
  "ai-usage-record-view": [],
  "user-manage": ["user-and-role"],
  "organization-manage": ["organization"],
  "role-manage": ["user-and-role"],
  "data-upload": [],
};
