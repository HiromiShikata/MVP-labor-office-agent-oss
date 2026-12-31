import type { ConsentRepository } from "./adapter-interface/repository/consent-repository";
export type ConsentFindResult = { outcome: "found"; record: NonNullable<Awaited<ReturnType<ConsentRepository["findLatest"]>>> } | { outcome: "not_found" };
export async function consentFind(input: { clientId: string }, ports: { repository: ConsentRepository }): Promise<ConsentFindResult> {
  const record = await ports.repository.findLatest(input.clientId);
  return record ? { outcome: "found", record } : { outcome: "not_found" };
}
