export interface ClientRepository {
  findTenantIdByClientId(clientId: string): Promise<string | null>;
}
