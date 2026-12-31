import { parseCsvWithLineNumbers } from "../csv/parse-csv";
import { checkRoleOperation } from "../role/check-role-operation";
import type { PermissionScope } from "../role/permission-scope";
import { ROLE_OPERATION_LEGACY_SCOPES, type RoleOperationGrant } from "../role/role-operation";
import type { User } from "../user/user";
import type { ImportRepository } from "./adapter-interface/repository/import-repository";
import { IMPORT_MAX_ROWS, type ImportRowReport, isImportHeader } from "./import-rows";

export const CLIENT_IMPORT_HEADER = ["name", "prefecture", "municipality", "industry", "employee_band"] as const;
const FIELD_MAX_LENGTH = 128;

type CheckedClientRow = {
  line: number;
  errors: string[];
  client: { name: string; prefecture: string; municipality: string; industry: string; employeeBand: string } | null;
};

export async function importClients(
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
    operation: "client-and-employee-register",
    visibility: "viewable-organizations",
    legacyScopes: ROLE_OPERATION_LEGACY_SCOPES,
  });
  if (gate === "denied") return { ok: false as const, error: "forbidden" as const };
  const records = parseCsvWithLineNumbers(input.csv);
  const header = records[0]?.fields ?? null;
  if (header === null) return { ok: false as const, error: "empty_file" as const };
  if (!isImportHeader(header, CLIENT_IMPORT_HEADER)) return { ok: false as const, error: "invalid_header" as const };
  const dataRecords = records.slice(1);
  if (dataRecords.length > IMPORT_MAX_ROWS) return { ok: false as const, error: "too_many_rows" as const };
  const existingClients = await ports.importRepository.listClientsInTenant(tenantId);
  const existingNames = new Set(existingClients.map((client) => client.name));
  const namesInFile = new Set<string>();
  const checkedRows: CheckedClientRow[] = [];
  for (const record of dataRecords) {
    const { fields, line } = record;
    if (fields.length !== CLIENT_IMPORT_HEADER.length) {
      checkedRows.push({ line, errors: ["column_count_mismatch"], client: null });
      continue;
    }
    const [rawName = "", rawPrefecture = "", rawMunicipality = "", rawIndustry = "", rawEmployeeBand = ""] = fields.map((field) => field.trim());
    const values = { name: rawName, prefecture: rawPrefecture, municipality: rawMunicipality, industry: rawIndustry, employeeBand: rawEmployeeBand };
    const errors: string[] = [];
    for (const value of Object.values(values)) {
      if (value === "") errors.push("field_required");
      else if (value.length > FIELD_MAX_LENGTH) errors.push("field_too_long");
    }
    if (namesInFile.has(values.name)) errors.push("duplicate_name_in_file");
    if (existingNames.has(values.name)) errors.push("duplicate_client_name");
    namesInFile.add(values.name);
    checkedRows.push({ line, errors: [...new Set(errors)], client: errors.length === 0 ? values : null });
  }
  const reports: ImportRowReport[] = checkedRows.map((row) => ({ line: row.line, status: row.errors.length === 0 ? "ok" : "error", errors: row.errors }));
  if (!input.confirm) return { ok: true as const, rows: reports, importedCount: 0, uploadRecordId: null };
  if (checkedRows.some((row) => row.errors.length > 0)) return { ok: false as const, error: "rows_invalid" as const, rows: reports };
  const uploadRecordId = newId();
  await ports.importRepository.commitClientImport({
    tenantId,
    actorUserId: input.actor.id,
    uploadRecord: { id: uploadRecordId, rowCount: dataRecords.length, importedCount: checkedRows.length, createdAt },
    clients: checkedRows.flatMap((row) => (row.client === null ? [] : [{ id: newId(), ...row.client, createdAt }])),
  });
  return { ok: true as const, rows: reports, importedCount: checkedRows.length, uploadRecordId };
}
