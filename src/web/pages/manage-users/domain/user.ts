import type { RoleOperationGrant } from "../../../../domain/role/role-operation";

export type UserRecord = { id: string; name?: string; email: string; fixedRole: "SuperAdmin" | "Owner" | null; roleIds: string[]; clientIds?: string[] };
export type RoleOption = { id: string; name: string; scopes: string[]; operations?: RoleOperationGrant[] };
export type ClientChoice = { id: string; name: string };
export type UserAccess = { userId: string; roleIds: string[]; clientIds: string[] };
export type OrganizationOption = { id: string; kind: "department" | "client"; name: string; memberUserIds: string[]; viewerUserIds: string[] };
export type UserIssueInput = { name: string; email: string; roleId: string | null; organizationId: string | null };
export type IssuedUser = { userId: string; name: string; email: string; initialPassword: string };
export type UserIssueError = "name-required" | "email-invalid" | "role-required";

export function isClientContactAffiliation(organizationId: string | null, organizations: readonly OrganizationOption[]): boolean {
  return organizations.some((organization) => organization.id === organizationId && organization.kind === "client");
}

export function validateUserIssueInput(input: UserIssueInput, clientContact = false): UserIssueError | null {
  if (input.name.trim() === "") return "name-required";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim())) return "email-invalid";
  if (!clientContact && input.roleId === null) return "role-required";
  return null;
}

export function userIssueErrorMessage(error: UserIssueError): string {
  switch (error) {
    case "name-required":
      return "氏名を入力してください";
    case "email-invalid":
      return "メールアドレスを正しく入力してください";
    case "role-required":
      return "ロールを選択してください";
  }
}

export function organizationNamesOfUser(userId: string, organizations: readonly OrganizationOption[]): string[] {
  return organizations.filter((organization) => organization.memberUserIds.includes(userId)).map((organization) => organization.name);
}

export function roleNamesOfUser(user: UserRecord, roles: readonly RoleOption[]): string[] {
  const names = roles.filter((role) => user.roleIds.includes(role.id)).map((role) => role.name);
  return user.fixedRole ? [user.fixedRole, ...names] : names;
}

export function roleLabelOfUser(user: UserRecord, roles: readonly RoleOption[], organizations: readonly OrganizationOption[]): string {
  const names = roleNamesOfUser(user, roles).join("、");
  if (names) return names;
  return organizations.some((organization) => organization.kind === "client" && organization.memberUserIds.includes(user.id)) ? "顧問先の担当者" : "未設定";
}
