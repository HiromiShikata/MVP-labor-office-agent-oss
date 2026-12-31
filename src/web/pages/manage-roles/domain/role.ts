import {
  ROLE_OPERATION_LEGACY_SCOPES,
  ROLE_OPERATIONS,
  type RoleOperation,
  type RoleOperationGrant,
  type RoleOperationVisibility,
} from "../../../../domain/role/role-operation";

export type RoleRecord = { id: string; name: string; scopes: string[]; operations?: RoleOperationGrant[] };
export type RoleSelection = Partial<Record<RoleOperation, RoleOperationVisibility>>;
export type RoleInput = { name: string; scopes: never[]; operations: RoleOperationGrant[] };
export type RoleInputError = "name-required" | "operation-required";

export const roleOperationLabels: Readonly<Record<RoleOperation, string>> = {
  "consultation-view": "相談の閲覧",
  "answer-draft-edit": "回答案の作成と編集",
  "answer-approve-reply": "回答の承認と返信",
  "procedure-draft-edit": "手続き案の作成と編集",
  "procedure-approve": "手続き案の承認",
  "client-and-employee-register": "顧問先と従業員の登録",
  "evidence-register": "根拠の資料の登録",
  "subsidy-candidate-view-update": "助成金候補の閲覧と更新",
  "ai-usage-record-view": "AI 利用記録の閲覧",
  "user-manage": "ユーザーの管理",
  "organization-manage": "組織の管理",
  "role-manage": "ロールの管理",
  "data-upload": "データのアップロード",
};

export const visibilityLabels: Readonly<Record<RoleOperationVisibility, string>> = {
  "viewable-organizations": "閲覧できる組織だけ",
  tenant: "テナント全体",
};

export function selectionOfRole(role: RoleRecord): RoleSelection {
  const selection: RoleSelection = {};
  for (const operation of ROLE_OPERATIONS) {
    const grants = (role.operations ?? []).filter((grant) => grant.operation === operation);
    const legacy = ROLE_OPERATION_LEGACY_SCOPES[operation].some((scope) => role.scopes.includes(scope));
    if (legacy || grants.some((grant) => grant.visibility === "tenant")) selection[operation] = "tenant";
    else if (grants.length > 0) selection[operation] = "viewable-organizations";
  }
  return selection;
}

export function grantsOfSelection(selection: RoleSelection): RoleOperationGrant[] {
  return ROLE_OPERATIONS.flatMap((operation) => {
    const visibility = selection[operation];
    return visibility ? [{ operation, visibility }] : [];
  });
}

export function roleSummary(role: RoleRecord): string[] {
  return grantsOfSelection(selectionOfRole(role)).map((grant) => `${roleOperationLabels[grant.operation]}（${visibilityLabels[grant.visibility]}）`);
}

export function validateRoleInput(input: RoleInput): RoleInputError | null {
  if (input.name.trim() === "") return "name-required";
  if (input.operations.length === 0) return "operation-required";
  return null;
}

export function roleInputErrorMessage(error: RoleInputError): string {
  return error === "name-required" ? "ロール名を入力してください" : "操作を一つ以上選択してください";
}
