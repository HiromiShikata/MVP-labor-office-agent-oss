export type TenantRecord = { id: string; name: string; ownerName?: string; ownerEmail: string; createdAt: string };
export type TenantCreateInput = { name: string; ownerName: string; ownerEmail: string };
export type TenantOwnerInput = { ownerName: string; ownerEmail: string };
export type TenantOwnerReplaced = { tenant: TenantRecord; initialPassword: string | null };
export type TenantCreated = { tenant: TenantRecord; initialPassword: string };
export type TenantInputError = "name-required" | "owner-name-required" | "owner-email-invalid";

export function validateTenantInput(input: TenantCreateInput): TenantInputError | null {
  if (input.name.trim() === "") return "name-required";
  return validateTenantOwnerInput(input);
}

export function validateTenantOwnerInput(input: TenantOwnerInput): TenantInputError | null {
  if (input.ownerName.trim() === "") return "owner-name-required";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.ownerEmail.trim())) return "owner-email-invalid";
  return null;
}

export function tenantInputErrorMessage(error: TenantInputError): string {
  switch (error) {
    case "name-required":
      return "事務所名を入力してください";
    case "owner-name-required":
      return "Owner の氏名を入力してください";
    case "owner-email-invalid":
      return "Owner のメールアドレスを正しく入力してください";
  }
}
