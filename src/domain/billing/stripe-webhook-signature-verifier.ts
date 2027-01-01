export type StripeWebhookSignatureVerifier = {
  verify(input: { payload: string; signatureHeader: string | null; secret: string; nowUnixSeconds: number; toleranceSeconds: number }): Promise<boolean>;
};
