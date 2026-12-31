export interface UserSessionTokenCodec {
  issue(): Promise<{ token: string; tokenDigest: string }>;
  digest(token: string): Promise<string>;
}
