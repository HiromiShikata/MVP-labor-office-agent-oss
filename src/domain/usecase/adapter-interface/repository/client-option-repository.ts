export type ClientOption = { id: string; name: string };
export interface ClientOptionRepository {
  listByTenant(tenantId: string): Promise<ClientOption[]>;
  listAssigned(tenantId: string, userId: string): Promise<ClientOption[]>;
}
