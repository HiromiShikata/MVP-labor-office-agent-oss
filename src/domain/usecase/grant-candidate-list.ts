import type { GrantCandidateRepository } from "./adapter-interface/repository/grant-candidate-repository";
export async function grantCandidateList(input: { clientId: string }, ports: { repository: GrantCandidateRepository }) {
  return { outcome: "listed" as const, candidates: await ports.repository.listCandidates(input.clientId) };
}
