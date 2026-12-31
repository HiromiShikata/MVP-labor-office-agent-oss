export interface TotpSecretGenerator {
  generate(): Uint8Array;
}
