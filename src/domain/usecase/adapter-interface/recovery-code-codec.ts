export interface RecoveryCodeCodec {
  issue(): Promise<{ code: string; codeDigest: string }>;
  digest(code: string): Promise<string>;
}
