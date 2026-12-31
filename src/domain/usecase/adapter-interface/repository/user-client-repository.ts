export interface UserClientRepository {
  listClientIdsForUser(userId: string): Promise<string[]>;
  replaceClientIdsForUser(userId: string, clientIds: readonly string[]): Promise<void>;
}
