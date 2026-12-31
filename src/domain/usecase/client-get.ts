import type { ClientRepository } from "./adapter-interface/repository/client-repository";

export type ClientGetResult = { outcome: "found"; client: NonNullable<Awaited<ReturnType<ClientRepository["find"]>>> } | { outcome: "not_found" };

export async function clientGet(input: { id: string }, ports: { repository: ClientRepository }): Promise<ClientGetResult> {
  const client = await ports.repository.find(input.id);
  return client ? { outcome: "found", client } : { outcome: "not_found" };
}
