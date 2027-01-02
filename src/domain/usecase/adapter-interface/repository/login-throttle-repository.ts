export type LoginThrottleReservation = { outcome: "reserved" } | { outcome: "blocked"; lockedUntil: string | null };

export interface LoginThrottleRepository {
  reserveAttempt(input: {
    scopeKey: string;
    tenantId: string | null;
    maxFailures: number;
    timestamp: string;
    windowStartCutoff: string;
  }): Promise<LoginThrottleReservation>;
  lockWhenExhausted(input: { scopeKey: string; maxFailures: number; lockedUntil: string }): Promise<{ newlyLocked: boolean }>;
  releaseAttempt(input: { scopeKey: string; maxFailures: number; clearFailures: boolean }): Promise<void>;
}
