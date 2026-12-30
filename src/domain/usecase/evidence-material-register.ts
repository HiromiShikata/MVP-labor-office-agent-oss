import type { EvidenceMaterialRecord, EvidenceMaterialRepository } from "./adapter-interface/repository/evidence-material-repository";

const TITLE_MAX_LENGTH = 200;
const BODY_MAX_LENGTH = 20000;
const LOCATOR_MAX_LENGTH = 200;
const SOURCE_URL_MAX_LENGTH = 2000;
const SOURCE_VERSION_MAX_LENGTH = 100;

export type EvidenceMaterialInput = {
  clientId: string | null;
  title: string;
  body: string;
  locator: string | null;
  sourceUrl: string;
  sourceVersion: string;
};

const boundedText = (value: unknown, maxLength: number) =>
  typeof value === "string" && value.trim() !== "" && value.trim().length <= maxLength ? value.trim() : null;

const isHttpsUrl = (value: string) => {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
};

export const parseEvidenceMaterialInput = (raw: unknown): EvidenceMaterialInput | null => {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
  const input = raw as Record<string, unknown>;
  const title = boundedText(input.title, TITLE_MAX_LENGTH);
  const body = boundedText(input.body, BODY_MAX_LENGTH);
  const sourceUrl = boundedText(input.sourceUrl, SOURCE_URL_MAX_LENGTH);
  const sourceVersion = boundedText(input.sourceVersion, SOURCE_VERSION_MAX_LENGTH);
  const locator = input.locator === undefined || input.locator === null ? null : boundedText(input.locator, LOCATOR_MAX_LENGTH);
  const clientId = input.clientId === undefined || input.clientId === null ? null : boundedText(input.clientId, 200);
  if (title === null || body === null || sourceUrl === null || sourceVersion === null) return null;
  if (!isHttpsUrl(sourceUrl)) return null;
  if (input.locator !== undefined && input.locator !== null && locator === null) return null;
  if (input.clientId !== undefined && input.clientId !== null && clientId === null) return null;
  return { clientId, title, body, locator, sourceUrl, sourceVersion };
};

export async function evidenceMaterialRegister(
  input: EvidenceMaterialInput & { tenantId: string; registeredBy: string },
  ports: { repository: EvidenceMaterialRepository; createId: () => string; timestamp: string },
): Promise<EvidenceMaterialRecord> {
  const record: EvidenceMaterialRecord = {
    id: ports.createId(),
    tenantId: input.tenantId,
    clientId: input.clientId,
    title: input.title,
    body: input.body,
    locator: input.locator,
    sourceUrl: input.sourceUrl,
    sourceVersion: input.sourceVersion,
    registeredBy: input.registeredBy,
    registeredAt: ports.timestamp,
  };
  await ports.repository.insert(record);
  return record;
}
