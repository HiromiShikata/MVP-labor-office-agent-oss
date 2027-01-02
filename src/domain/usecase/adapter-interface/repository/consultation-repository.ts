import type { ConsultationAnswer, EvidenceForAnswer } from "../../../consultation/consultation-answer-generator";
export type ConsultationRecord = {
  id: string;
  clientId: string;
  subject: string;
  question?: string;
  status: string;
  createdAt: string;
  updatedAt?: string;
  disposition?: string;
  reasons?: string[];
  clientName?: string;
  topic?: string;
};
export type ConsultationAnswerRecord = { body: string; confidence: number; disposition: string; approvedBy: string | null };
export type EvidenceRecord = Omit<EvidenceForAnswer, "body"> & {
  sourceUrl: string;
  kind?: "law" | "guidance";
  body?: string;
  sourceVersion?: string;
  effectiveOn?: string | null;
};
export type ConsultationEvidenceRecord = EvidenceForAnswer & { sourceUrl: string };
export type ConsultationRepository = {
  findEvidence(query: string): Promise<ConsultationEvidenceRecord[]>;
  findUsage(day: string): Promise<number>;
  recordUsage(day: string, neurons: number): Promise<void>;
  create(record: {
    id: string;
    clientId: string;
    subject: string;
    status: string;
    createdAt: string;
    updatedAt: string;
    disposition: string;
    reasons: string[];
    topic?: string;
  }): Promise<void>;
  createMessage(record: { id: string; consultationId: string; body: string; createdAt: string }): Promise<void>;
  createAnswer(record: {
    id: string;
    consultationId: string;
    body: string;
    confidence: number;
    disposition: string;
    createdAt: string;
    reasons?: string[];
  }): Promise<void>;
  createAgentRun(record: {
    id: string;
    consultationId: string;
    evidenceIds: string[];
    confidence: number | null;
    decision: string;
    model: string;
    task?: string;
    createdAt: string;
  }): Promise<void>;
  list(clientId: string | null, status: string | null): Promise<ConsultationRecord[]>;
  find(id: string): Promise<ConsultationRecord | null>;
  findAnswer(id: string): Promise<ConsultationAnswerRecord | null>;
  updateAnswerBody?: (id: string, body: string, markHumanEdit?: boolean) => Promise<boolean>;
  findAgentEvidenceIds(id: string): Promise<string[]>;
  findEvidenceByIds(ids: string[]): Promise<Array<Pick<EvidenceRecord, "id" | "title" | "locator" | "sourceUrl"> & { body?: string }>>;
  approve(id: string, timestamp: string, approvedBy: string): Promise<void>;
  requestReview(id: string, timestamp: string): Promise<void>;
};
export type ConsultationAnswerResult = {
  answer: ConsultationAnswer;
  evidence: EvidenceRecord[];
  disposition: string;
  reasons: string[];
  consultationId: string;
};
