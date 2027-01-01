import type { ConsultationRepository } from "./adapter-interface/repository/consultation-repository";
export type ConsultationListResult = { outcome: "success"; consultations: Awaited<ReturnType<ConsultationRepository["list"]>>; total: number };
export const consultationList = (
  input: { clientId: string | null; status: string | null; query?: string; limit?: number; offset?: number },
  ports: { repository: ConsultationRepository },
): Promise<ConsultationListResult> =>
  ports.repository.list(input.clientId, input.status).then((consultations) => {
    const query = input.query?.toLocaleLowerCase() ?? "";
    const filtered = query ? consultations.filter((item) => (item.subject ?? item.question ?? "").toLocaleLowerCase().includes(query)) : consultations;
    const offset = input.offset ?? 0;
    const limit = input.limit ?? filtered.length;
    return { outcome: "success", consultations: filtered.slice(offset, offset + limit), total: filtered.length };
  });
