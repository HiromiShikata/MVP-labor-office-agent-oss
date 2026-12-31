import type { ConsentRecord, ConsentRepository } from "./adapter-interface/repository/consent-repository";
export type ConsentRecordResult = { outcome: "saved"; record: ConsentRecord };
export async function consentRecord(input: ConsentRecord, ports: { repository: ConsentRepository }): Promise<ConsentRecordResult> {
  await ports.repository.save(input);
  return { outcome: "saved", record: input };
}
