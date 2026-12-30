export type ImportDepartment = { id: string; name: string };
export type ImportClient = { id: string; name: string; organized: boolean };
export type ImportUploadRecord = { id: string; rowCount: number; importedCount: number; createdAt: string };
export type UserImportCommit = {
  tenantId: string;
  actorUserId: string;
  uploadRecord: ImportUploadRecord;
  users: Array<{ id: string; name: string; email: string; passwordHash: string; roleId: string | null; organizationId: string | null }>;
};
export type OrganizationImportCommit = {
  tenantId: string;
  actorUserId: string;
  uploadRecord: ImportUploadRecord;
  organizations: Array<{ id: string; kind: "department"; name: string } | { id: string; kind: "client"; clientId: string }>;
};
export type ClientImportCommit = {
  tenantId: string;
  actorUserId: string;
  uploadRecord: ImportUploadRecord;
  clients: Array<{
    id: string;
    name: string;
    prefecture: string;
    municipality: string;
    industry: string;
    employeeBand: string;
    createdAt: string;
  }>;
};
export interface ImportRepository {
  listDepartmentsInTenant(tenantId: string): Promise<ImportDepartment[]>;
  listClientsInTenant(tenantId: string): Promise<ImportClient[]>;
  commitUserImport(input: UserImportCommit): Promise<void>;
  commitOrganizationImport(input: OrganizationImportCommit): Promise<void>;
  commitClientImport(input: ClientImportCommit): Promise<void>;
}
