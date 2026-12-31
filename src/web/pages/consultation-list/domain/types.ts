export type ConsultationListRecord = {
  id: string;
  clientId: string;
  subject: string;
  question?: string;
  status: string;
  createdAt: string;
  reasons?: string[];
  clientName?: string;
  topic?: string;
  confidence?: number;
  evidenceCount?: number;
};
export type ConsultationListResponse = {
  consultations: ConsultationListRecord[];
  total: number;
  statusCounts?: { needs_review: number; auto_answered: number; replied: number };
};
