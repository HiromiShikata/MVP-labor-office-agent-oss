export type PortalConsultationCitation = { title: string; locator: string; sourceUrl: string };
export type PortalConsultationRecord = {
  id: string;
  subject: string;
  question: string;
  status: string;
  label?: string;
  reasons?: string[];
  answer?: { body: string; citations?: PortalConsultationCitation[] };
};
export type PortalConsultationResponse = { consultations: PortalConsultationRecord[]; total: number };
