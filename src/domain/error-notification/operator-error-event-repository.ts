import type { OperatorErrorEvent } from "./operator-error-event";

export interface OperatorErrorEventRepository {
  save(event: OperatorErrorEvent): Promise<void>;
  claimUnsent(claimId: string): Promise<number>;
  listClaimed(claimId: string): Promise<{ id: string; event: OperatorErrorEvent }[]>;
  markSent(claimId: string, sentAt: string): Promise<void>;
  releaseClaim(claimId: string): Promise<void>;
}
