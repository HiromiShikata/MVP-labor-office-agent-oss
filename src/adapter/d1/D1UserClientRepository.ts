import type { UserClientRepository } from "../../domain/usecase/adapter-interface/repository/user-client-repository";
export class D1UserClientRepository implements UserClientRepository {
  constructor(private readonly db: D1Database) {}
  async listClientIdsForUser(userId: string) {
    const rows = await this.db.prepare("SELECT client_id FROM user_clients WHERE user_id=? ORDER BY client_id").bind(userId).all<{ client_id: string }>();
    return rows.results.map((row) => row.client_id);
  }
  async replaceClientIdsForUser(userId: string, clientIds: readonly string[]) {
    await this.db.prepare("DELETE FROM user_clients WHERE user_id=?").bind(userId).run();
    for (const clientId of [...new Set(clientIds)])
      await this.db.prepare("INSERT INTO user_clients(user_id,client_id) VALUES(?,?)").bind(userId, clientId).run();
  }
}
