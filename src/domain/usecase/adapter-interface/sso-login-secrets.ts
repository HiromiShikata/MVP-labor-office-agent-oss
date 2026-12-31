export type SsoLoginSecrets = { state: string; stateDigest: string; nonce: string; codeVerifier: string; codeChallenge: string };
export interface SsoLoginSecretGenerator {
  issue(): Promise<SsoLoginSecrets>;
  digest(state: string): Promise<string>;
}
