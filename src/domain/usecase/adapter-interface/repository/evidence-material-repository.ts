export type EvidenceMaterialRecord = {
  id: string;
  tenantId: string;
  clientId: string | null;
  title: string;
  body: string;
  locator: string | null;
  sourceUrl: string;
  sourceVersion: string;
  registeredBy: string;
  registeredAt: string;
};
export type EvidenceMaterialRepository = {
  insert(record: EvidenceMaterialRecord): Promise<void>;
};
