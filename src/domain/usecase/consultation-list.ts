import type { ConsultationRepository } from "./adapter-interface/repository/consultation-repository";
export type ConsultationListResult = { outcome: "success"; consultations: Awaited<ReturnType<ConsultationRepository["list"]>> };
export const consultationList = (
  input: { clientId: string | null; status: string | null },
  ports: { repository: ConsultationRepository },
): Promise<ConsultationListResult> => ports.repository.list(input.clientId, input.status).then((consultations) => ({ outcome: "success", consultations }));
