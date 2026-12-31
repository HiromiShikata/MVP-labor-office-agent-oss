export type PortalConsultationCitation = { title: string; locator: string | null; sourceUrl: string; excerpt?: string };
export type PortalConsultationDetail = {
  id: string;
  clientId: string;
  subject: string;
  question?: string;
  status: string;
  reasons?: string[];
  answer?: string | { body: string; citations?: PortalConsultationCitation[] };
};
