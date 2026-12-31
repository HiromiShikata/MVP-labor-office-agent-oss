import { routePathOf } from "./route-path";

export type RateLimitBinding = { limit(options: { key: string }): Promise<{ success: boolean }> };

export type CredentialAttemptLimitBindings = {
  LOGIN_PAIR_RATE_LIMITER: RateLimitBinding;
  LOGIN_IP_RATE_LIMITER: RateLimitBinding;
  SSO_START_IP_RATE_LIMITER: RateLimitBinding;
};

const limitedResponse = () =>
  new Response(JSON.stringify({ error: "試行回数が多すぎます。しばらく待ってから再度お試しください" }), {
    status: 429,
    headers: { "content-type": "application/json", "retry-after": "60" },
  });

const unavailableResponse = () =>
  new Response(JSON.stringify({ error: "サービスを一時的に利用できません。しばらく待ってから再度お試しください" }), {
    status: 503,
    headers: { "content-type": "application/json", "retry-after": "60" },
  });

const attemptEntryOf = (request: Request): "login" | "ssoStart" | null => {
  const pathname = routePathOf(request);
  if (request.method === "POST" && pathname === "/api/auth/login") return "login";
  if (request.method === "GET" && pathname === "/api/auth/sso/start") return "ssoStart";
  return null;
};

const loginEmailOf = async (request: Request): Promise<string | null> => {
  const body = (await request
    .clone()
    .json()
    .catch(() => null)) as { email?: unknown } | null;
  return typeof body?.email === "string" ? body.email.trim().toLowerCase() : null;
};

export async function credentialAttemptRejection(
  request: Request,
  input: { env: { CREDENTIAL_ATTEMPT_LIMIT?: string }; bindings: Partial<CredentialAttemptLimitBindings> | undefined },
): Promise<Response | null> {
  const entry = attemptEntryOf(request);
  if (entry === null) return null;
  if (input.env.CREDENTIAL_ATTEMPT_LIMIT === "disabled") return null;
  const bindings = input.bindings;
  const addressLimiter = entry === "login" ? bindings?.LOGIN_IP_RATE_LIMITER : bindings?.SSO_START_IP_RATE_LIMITER;
  const pairLimiter = bindings?.LOGIN_PAIR_RATE_LIMITER;
  if (!addressLimiter || (entry === "login" && !pairLimiter)) {
    console.error(`credential attempt limit bindings are missing; refused ${request.method} ${new URL(request.url).pathname}`);
    return unavailableResponse();
  }
  const address = request.headers.get("cf-connecting-ip") ?? "unknown";
  const byAddress = await addressLimiter.limit({ key: JSON.stringify([address]) });
  if (!byAddress.success) return limitedResponse();
  if (entry === "login") {
    const email = await loginEmailOf(request);
    if (email !== null && pairLimiter) {
      const byPair = await pairLimiter.limit({ key: JSON.stringify([address, email]) });
      if (!byPair.success) return limitedResponse();
    }
  }
  return null;
}
