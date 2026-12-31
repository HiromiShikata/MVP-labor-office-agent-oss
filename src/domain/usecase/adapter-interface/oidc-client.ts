export type OidcVerifiedIdentity = { issuer: string; subject: string; email: string | null; emailVerified: boolean | null };
export type OidcCodeExchangeInput = {
  issuer: string;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  code: string;
  codeVerifier: string;
  expectedNonce: string;
  nowSeconds: number;
};
export type OidcCodeExchangeResult =
  { outcome: "verified"; identity: OidcVerifiedIdentity } | { outcome: "rejected"; reason: "token_request_failed" | "invalid_id_token" };
export interface OidcClient {
  resolveAuthorizationEndpoint(issuer: string): Promise<string>;
  exchangeCode(input: OidcCodeExchangeInput): Promise<OidcCodeExchangeResult>;
}
