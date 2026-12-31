import { Hono } from "hono";
import { D1TermsConsentRepository } from "../adapter/d1/D1TermsConsentRepository";
import { D1TermsVersionRepository } from "../adapter/d1/D1TermsVersionRepository";
import { isTermsVersionKind, type TermsVersionKind } from "../domain/terms/terms-version";
import type { User } from "../domain/user/user";

type TermsEnv = {
  Bindings: {
    DB: D1Database;
    TENANT_AUTH_ENABLED?: string;
    PRODUCT_NAME?: string;
    PRICE_MONTHLY_TAX_INCLUDED_YEN?: string;
    PRICE_MONTHLY_TAX_EXCLUDED_YEN?: string;
    AI_ANSWER_MONTHLY_LIMIT?: string;
    USER_LIMIT?: string;
  };
  Variables: { user: User | null };
};
export const termsRoutes = new Hono<TermsEnv>();
const error = (message: string, status: 400 | 401 | 404 | 409 | 500) =>
  new Response(JSON.stringify({ error: message }), { status, headers: { "content-type": "application/json" } });
const now = () => new Date().toISOString();
const id = () => crypto.randomUUID();
const current = async (db: D1Database, kind: TermsVersionKind) => new D1TermsVersionRepository(db).findCurrent(kind, now());

termsRoutes.get("/api/terms/current", async (c) => {
  if (c.env.TENANT_AUTH_ENABLED !== "true") return error("not_found", 404);
  const kind = c.req.query("kind");
  if (!isTermsVersionKind(kind)) return error(`invalid terms kind: ${kind ?? "missing"}`, 400);
  const version = await current(c.env.DB, kind);
  if (!version) return error(`no effective version for ${kind}`, 404);
  return c.json({ kind: version.kind, name: version.name, effectiveAt: version.effectiveAt, body: version.body });
});
termsRoutes.post("/api/terms/consents", async (c) => {
  if (c.env.TENANT_AUTH_ENABLED !== "true") return error("not_found", 404);
  const user = c.get("user");
  if (!user?.tenantId) return error("unauthorized", 401);
  let input: { kind?: unknown; name?: unknown };
  try {
    input = (await c.req.json()) as { kind?: unknown; name?: unknown };
  } catch {
    return error("invalid_request", 400);
  }
  if (!isTermsVersionKind(input.kind) || (input.kind !== "terms-of-service" && input.kind !== "privacy-policy") || typeof input.name !== "string")
    return error("invalid_request", 400);
  const version = await current(c.env.DB, input.kind);
  if (!version || version.name !== input.name) return error(`version is not current for ${input.kind}`, 409);
  const repository = new D1TermsConsentRepository(c.env.DB);
  const consent = {
    id: id(),
    tenantId: user.tenantId,
    userId: user.id,
    termsVersionId: version.id,
    kind: version.kind,
    name: version.name,
    consentedAt: now(),
  } as const;
  const auditEvent = {
    id: id(),
    tenantId: user.tenantId,
    actorUserId: user.id,
    action: "POST /api/terms/consents",
    targetPath: "/api/terms/consents",
    status: 201,
    occurredAt: consent.consentedAt,
  };
  let created: boolean;
  try {
    created = await repository.createWithAuditEvent(consent, auditEvent);
  } catch (failure) {
    console.error(failure);
    return error("audit_write_failed", 500);
  }
  const saved = created ? consent : await repository.findByUserAndVersion(user.id, version.id);
  if (!saved) return error("consent_not_found", 500);
  return c.json({ tenantId: saved.tenantId, userId: saved.userId, kind: saved.kind, name: saved.name, consentedAt: saved.consentedAt }, created ? 201 : 200);
});
termsRoutes.get("/api/terms/owner-consent-status", async (c) => {
  if (c.env.TENANT_AUTH_ENABLED !== "true") return error("not_found", 404);
  const user = c.get("user");
  if (!user?.tenantId) return error("unauthorized", 401);
  const repository = new D1TermsConsentRepository(c.env.DB);
  const terms = await current(c.env.DB, "terms-of-service");
  const privacy = await current(c.env.DB, "privacy-policy");
  return c.json({
    hasOwnerAcceptedCurrentTermsOfService: terms ? await repository.hasOwnerConsent(user.tenantId, "terms-of-service", terms.id) : false,
    hasOwnerAcceptedCurrentPrivacyPolicy: privacy ? await repository.hasOwnerConsent(user.tenantId, "privacy-policy", privacy.id) : false,
  });
});
termsRoutes.get("/api/application/confirmation", async (c) => {
  if (c.env.TENANT_AUTH_ENABLED !== "true") return error("not_found", 404);
  const required = ["PRODUCT_NAME", "PRICE_MONTHLY_TAX_INCLUDED_YEN", "PRICE_MONTHLY_TAX_EXCLUDED_YEN", "AI_ANSWER_MONTHLY_LIMIT", "USER_LIMIT"] as const;
  for (const binding of required) if (!c.env[binding]) return error(`missing binding: ${binding}`, 500);
  const included = Number(c.env.PRICE_MONTHLY_TAX_INCLUDED_YEN);
  const excluded = Number(c.env.PRICE_MONTHLY_TAX_EXCLUDED_YEN);
  const limit = Number(c.env.AI_ANSWER_MONTHLY_LIMIT);
  if (!Number.isInteger(included) || !Number.isInteger(excluded) || !Number.isInteger(limit)) return error("invalid numeric binding", 500);
  if (included !== excluded + Math.floor(excluded / 10)) return error("consumption tax does not match", 500);
  const userLimit = c.env.USER_LIMIT === "unlimited" ? "unlimited" : Number(c.env.USER_LIMIT);
  if (userLimit !== "unlimited" && (!Number.isInteger(userLimit) || userLimit <= 0)) return error("USER_LIMIT must be a positive integer or unlimited", 500);
  return c.json({
    productName: c.env.PRODUCT_NAME,
    usage: { aiAnswerMonthlyLimit: limit, userLimit },
    price: { taxIncludedYen: included, taxExcludedYen: excluded, consumptionTaxRate: 0.1 },
    paymentTiming: "毎月、契約開始日に前払い",
    paymentMethod: "クレジットカード",
    serviceStartTiming: "決済完了後に提供開始",
    autoRenewal: "毎月自動更新",
    cancellationTerms: "次回更新日の前日までに解約",
    dataRetentionDaysAfterContractEnd: 90,
  });
});
