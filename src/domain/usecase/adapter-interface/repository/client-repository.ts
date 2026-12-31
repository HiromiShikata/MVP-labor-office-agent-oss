export type ClientRecord = {
  id: string;
  name: string;
  prefecture: string;
  municipality: string;
  industry: string;
  employeeBand: string;
};

export type ClientRegistration = Omit<ClientRecord, "id"> & { tenantId?: string | null };

export type ClientListCriteria = { query: string; limit: number; offset: number; clientIds?: readonly string[] };

export interface ClientRepository {
  findTenantIdByClientId(clientId: string): Promise<string | null>;
  findByRegistrationDetails?(input: ClientRegistration): Promise<ClientRecord | null>;
  list(criteria: ClientListCriteria): Promise<{ records: ClientRecord[]; total: number }>;
  find(id: string): Promise<ClientRecord | null>;
  update?(input: ClientRecord): Promise<ClientRecord | null>;
  register?(input: Omit<ClientRecord, "id"> & { id: string; tenantId?: string | null }): Promise<{ record: ClientRecord; created: boolean }>;
}
