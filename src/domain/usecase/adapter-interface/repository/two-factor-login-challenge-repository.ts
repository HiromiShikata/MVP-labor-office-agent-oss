import type { TwoFactorLoginChallenge } from "../../../two-factor/two-factor";

export interface TwoFactorLoginChallengeRepository {
  create(challenge: TwoFactorLoginChallenge): Promise<void>;
  findByTokenDigest(tokenDigest: string): Promise<TwoFactorLoginChallenge | null>;
  consume(tokenDigest: string, timestamp: string): Promise<boolean>;
}
