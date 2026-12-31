import { TOTP_PERIOD_SECONDS } from "./two-factor";

export function buildTotpUri(input: { issuer: string; accountName: string; secretBase32: string }): string {
  const issuer = encodeURIComponent(input.issuer);
  const label = `${issuer}:${encodeURIComponent(input.accountName)}`;
  return `otpauth://totp/${label}?secret=${input.secretBase32}&issuer=${issuer}&algorithm=SHA1&digits=6&period=${TOTP_PERIOD_SECONDS}`;
}
