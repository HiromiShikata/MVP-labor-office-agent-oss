import { parseCsvWithLineNumbers } from "../csv/parse-csv";
import { checkRoleOperation } from "../role/check-role-operation";
import type { PermissionScope } from "../role/permission-scope";
import { ROLE_OPERATION_LEGACY_SCOPES, type RoleOperationGrant } from "../role/role-operation";
import type { User } from "../user/user";
import type { ImportRepository } from "./adapter-interface/repository/import-repository";
import { IMPORT_MAX_ROWS, type ImportRowReport, isImportHeader } from "./import-rows";

export const ORGANIZATION_IMPORT_HEADER = ["kind", "name"] as const;
const NAME_MAX_LENGTH = 64;

type CheckedOrganizationRow = {
  line: number;
  errors: string[];
  organization: { kind: "department"; name: string } | { kind: "client"; clientId: string } | null;
};

export async function importOrganizations(
  ports: { importRepository: ImportRepository },
  input: { actor: User; actorScopes: readonly PermissionScope[]; actorOperations: readonly RoleOperationGrant[]; csv: string; confirm: boolean },
  createdAt: string,
  newId: () => string,
) {
  const tenantId = input.actor.tenantId;
  if (!tenantId) return { ok: false as const, error: "forbidden" as const };
  const gate = checkRoleOperation({
    actor: input.actor,
    grantedScopes: input.actorScopes,
    grantedOperations: input.actorOperations,
    operation: "organization-manage",
    visibility: "tenant",
    legacyScopes: ROLE_OPERATION_LEGACY_SCOPES,
  });
  if (gate === "denied") return { ok: false as const, error: "forbidden" as const };
  const records = parseCsvWithLineNumbers(input.csv);
  const header = records[0]?.fields ?? null;
  if (header === null) return { ok: false as const, error: "empty_file" as const };
  if (!isImportHeader(header, ORGANIZATION_IMPORT_HEADER)) return { ok: false as const, error: "invalid_header" as const };
  const dataRecords = records.slice(1);
  if (dataRecords.length > IMPORT_MAX_ROWS) return { ok: false as const, error: "too_many_rows" as const };
  const departments = await ports.importRepository.listDepartmentsInTenant(tenantId);
  const clients = await ports.importRepository.listClientsInTenant(tenantId);
  const departmentNames = new Set(departments.map((department) => department.name));
  const namesInFile = new Set<string>();
  const clientIdsInFile = new Set<string>();
  const checkedRows: CheckedOrganizationRow[] = [];
  for (const record of dataRecords) {
    const { fields, line } = record;
    if (fields.length !== ORGANIZATION_IMPORT_HEADER.length) {
      checkedRows.push({ line, errors: ["column_count_mismatch"], organization: null });
      continue;
    }
    const [kind = "", name = ""] = fields.map((field) => field.trim());
    const errors: string[] = [];
    let organization: CheckedOrganizationRow["organization"] = null;
    if (kind === "department") {
      if (name === "") errors.push("name_required");
      else if (name.length > NAME_MAX_LENGTH) errors.push("name_too_long");
      else if (departmentNames.has(name) || namesInFile.has(name)) errors.push("duplicate_department_name");
      else {
        namesInFile.add(name);
        organization = { kind: "department", name };
      }
    } else if (kind === "client") {
      const matches = clients.filter((client) => client.name === name);
      const [client = null] = matches;
      if (matches.length === 0 || client === null) errors.push("client_not_found");
      else if (matches.length > 1) errors.push("client_ambiguous");
      else if (client.organized) errors.push("client_already_organized");
      else if (clientIdsInFile.has(client.id)) errors.push("duplicate_client_in_file");
      else {
        clientIdsInFile.add(client.id);
        organization = { kind: "client", clientId: client.id };
      }
    } else errors.push("invalid_kind");
    checkedRows.push({ line, errors, organization: errors.length === 0 ? organization : null });
  }
  const reports: ImportRowReport[] = checkedRows.map((row) => ({
    line: row.line,
    status: row.errors.length === 0 ? "ok" : "error",
    errors: row.errors,
  }));
  if (!input.confirm) return { ok: true as const, rows: reports, importedCount: 0, uploadRecordId: null };
  if (checkedRows.some((row) => row.errors.length > 0)) return { ok: false as const, error: "rows_invalid" as const, rows: reports };
  const uploadRecordId = newId();
  const organizations = checkedRows.flatMap((row) => (row.organization === null ? [] : [row.organization]));
  await ports.importRepository.commitOrganizationImport({
    tenantId,
    actorUserId: input.actor.id,
    uploadRecord: { id: uploadRecordId, rowCount: dataRecords.length, importedCount: organizations.length, createdAt },
    organizations: organizations.map((organization) =>
      organization.kind === "department"
        ? { id: newId(), kind: "department" as const, name: organization.name }
        : { id: newId(), kind: "client" as const, clientId: organization.clientId },
    ),
  });
  return { ok: true as const, rows: reports, importedCount: organizations.length, uploadRecordId };
}
