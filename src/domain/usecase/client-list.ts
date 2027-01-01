import type { ClientRepository } from "./adapter-interface/repository/client-repository";

export type ClientListResult = { outcome: "success"; clients: Awaited<ReturnType<ClientRepository["list"]>>["records"]; total: number };

export function clientList(input: Parameters<ClientRepository["list"]>[0], ports: { repository: ClientRepository }): Promise<ClientListResult> {
  return ports.repository.list(input).then((result) => ({ outcome: "success", clients: result.records, total: result.total }));
}
