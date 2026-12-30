export type EmailAddressParseResult = { outcome: "valid"; email: string } | { outcome: "invalid" };
export function parseEmailAddress(input: string): EmailAddressParseResult {
  const email = input.trim().toLowerCase();
  if (email.length > 254 || /\s/.test(email) || email.split("@").length !== 2) return { outcome: "invalid" };
  const [local, domain] = email.split("@");
  return local && local.length <= 64 && domain && !domain.startsWith(".") && domain.includes(".") ? { outcome: "valid", email } : { outcome: "invalid" };
}
