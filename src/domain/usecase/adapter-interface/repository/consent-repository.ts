export type ConsentRecord = { clientId: string; noticeVersion: string; consentedBy: string; consentedAt: string };
export interface ConsentRepository {
  findLatest(clientId: string): Promise<ConsentRecord | null>;
  save(record: ConsentRecord): Promise<void>;
}
