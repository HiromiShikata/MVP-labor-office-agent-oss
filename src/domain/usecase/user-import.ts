import { parseCsvWithLineNumbers } from "../csv/parse-csv";
import { checkPermissionScope } from "../role/check-permission-scope";
import { checkRoleOperation } from "../role/check-role-operation";
import type { PermissionScope } from "../role/permission-scope";
import { ROLE_OPERATION_LEGACY_SCOPES, type RoleOperationGrant } from "../role/role-operation";
import { parseEmailAddress } from "../user/email-address";
import type { User } from "../user/user";
import type { InitialPasswordGenerator } from "./adapter-interface/initial-password-generator";
import type { PasswordHasher } from "./adapter-interface/password-hasher";
import type { ImportRepository } from "./adapter-interface/repository/import-repository";
import type { RoleRepository } from "./adapter-interface/repository/role-repository";
import type { UserRepository } from "./adapter-interface/repository/user-repository";
import { IMPORT_MAX_ROWS, type ImportRowReport, isImportHeader } from "./import-rows";

const actorCheck = (
  input: { actor: User; actorScopes: readonly PermissionScope[]; actorOperations: readonly RoleOperationGrant[] },
  operation: RoleOperationGrant["operation"],
  visibility: RoleOperationGrant["visibility"],
) =>
  checkRoleOperation({
    actor: input.actor,
    grantedScopes: input.actorScopes,
    grantedOperations: input.actorOperations,
    operation,
    visibility,
    legacyScopes: ROLE_OPERATION_LEGACY_SCOPES,
  });

export const USER_IMPORT_HEADER = ["name", "email", "role", "organization"] as const;
const NAME_MAX_LENGTH = 64;

type CheckedUserRow = {
  line: number;
  errors: string[];
  user: { name: string; email: string; roleId: string | null; organizationId: string | null } | null;
};

export async function importUsers(
  ports: {
    userRepository: UserRepository;
    roleRepository: RoleRepository;
    importRepository: ImportRepository;
    passwordHasher: PasswordHasher;
    initialPasswordGenerator: InitialPasswordGenerator;
  },
  input: { actor: User; actorScopes: readonly PermissionScope[]; actorOperations: readonly RoleOperationGrant[]; csv: string; confirm: boolean },
  createdAt: string,
  newId: () => string,
) {
  const tenantId = input.actor.tenantId;
  if (!tenantId) return { ok: false as const, error: "forbidden" as const };
  if (actorCheck(input, "user-manage", "tenant") === "denied") return { ok: false as const, error: "forbidden" as const };
  const records = parseCsvWithLineNumbers(input.csv);
  const header = records[0]?.fields ?? null;
  if (header === null) return { ok: false as const, error: "empty_file" as const };
  if (!isImportHeader(header, USER_IMPORT_HEADER)) return { ok: false as const, error: "invalid_header" as const };
  const dataRecords = records.slice(1);
  if (dataRecords.length > IMPORT_MAX_ROWS) return { ok: false as const, error: "too_many_rows" as const };
  const roles = await ports.roleRepository.listByTenant(tenantId);
  const departments = await ports.importRepository.listDepartmentsInTenant(tenantId);
  const roleByName = new Map(roles.map((role) => [role.name, role]));
  const departmentIdByName = new Map(departments.map((department) => [department.name, department.id]));
  const emailsInFile = new Set<string>();
  const checkedRows: CheckedUserRow[] = [];
  for (const record of dataRecords) {
    const { fields, line } = record;
    if (fields.length !== USER_IMPORT_HEADER.length) {
      checkedRows.push({ line, errors: ["column_count_mismatch"], user: null });
      continue;
    }
    const [name = "", rawEmail = "", roleName = "", organizationName = ""] = fields.map((field) => field.trim());
    const errors: string[] = [];
    if (name === "") errors.push("name_required");
    else if (name.length > NAME_MAX_LENGTH) errors.push("name_too_long");
    const parsed = parseEmailAddress(rawEmail);
    let email: string | null = null;
    if (parsed.outcome === "invalid") errors.push("invalid_email");
    else {
      email = parsed.email;
      if (emailsInFile.has(parsed.email)) errors.push("duplicate_email_in_file");
      emailsInFile.add(parsed.email);
      if (await ports.userRepository.findByEmail(parsed.email)) errors.push("email_taken");
    }
    const role = roleName === "" ? null : (roleByName.get(roleName) ?? null);
    if (roleName !== "" && role === null) errors.push("role_not_found");
    else if (role?.scopes.some((scope) => checkPermissionScope({ user: input.actor, grantedScopes: input.actorScopes, requiredScope: scope }) === "denied"))
      errors.push("role_scope_not_granted");
    else if (role !== null && (role.operations ?? []).some((grant) => actorCheck(input, grant.operation, grant.visibility) === "denied"))
      errors.push("role_operation_not_granted");
    if (
      roleName !== "" &&
      actorCheck(input, "role-manage", "tenant") === "denied" &&
      !errors.some((error) => ["role_not_found", "role_scope_not_granted", "role_operation_not_granted"].includes(error))
    )
      errors.push("role_not_granted");
    let organizationId: string | null = null;
    if (organizationName !== "") {
      organizationId = departmentIdByName.get(organizationName) ?? null;
      if (organizationId === null) errors.push("organization_not_found");
    }
    const user = errors.length === 0 && email !== null ? { name, email, roleId: role?.id ?? null, organizationId } : null;
    checkedRows.push({ line, errors, user });
  }
  const reports: ImportRowReport[] = checkedRows.map((row) => ({
    line: row.line,
    status: row.errors.length === 0 ? "ok" : "error",
    errors: row.errors,
  }));
  if (!input.confirm) return { ok: true as const, rows: reports, importedCount: 0, uploadRecordId: null };
  if (checkedRows.some((row) => row.errors.length > 0)) return { ok: false as const, error: "rows_invalid" as const, rows: reports };
  const uploadRecordId = newId();
  const committed: Array<{ line: number; id: string; initialPassword: string; passwordHash: string; user: NonNullable<CheckedUserRow["user"]> }> = [];
  for (const row of checkedRows) {
    if (row.user === null) continue;
    const initialPassword = ports.initialPasswordGenerator.generate();
    committed.push({
      line: row.line,
      id: newId(),
      initialPassword,
      passwordHash: await ports.passwordHasher.hash(initialPassword),
      user: row.user,
    });
  }
  await ports.importRepository.commitUserImport({
    tenantId,
    actorUserId: input.actor.id,
    uploadRecord: { id: uploadRecordId, rowCount: dataRecords.length, importedCount: committed.length, createdAt },
    users: committed.map((entry) => ({
      id: entry.id,
      name: entry.user.name,
      email: entry.user.email,
      passwordHash: entry.passwordHash,
      roleId: entry.user.roleId,
      organizationId: entry.user.organizationId,
    })),
  });
  const rows = reports.map((report) => {
    const entry = committed.find((item) => item.line === report.line);
    return entry ? { ...report, initialPassword: entry.initialPassword } : report;
  });
  return { ok: true as const, rows, importedCount: committed.length, uploadRecordId };
}
