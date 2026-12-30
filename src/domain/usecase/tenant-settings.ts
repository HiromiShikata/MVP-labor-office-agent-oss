import { parseEmailAddress } from "../user/email-address";
import type { User } from "../user/user";
import type { TenantRepository } from "./adapter-interface/repository/tenant-repository";
import type { ConsultationAutoAnswer, TenantSettingsRepository, TenantSettingsValues } from "./adapter-interface/repository/tenant-settings-repository";

const OFFICE_NAME_MAX_LENGTH = 64;
const CONSULTATION_AUTO_ANSWER_VALUES: readonly ConsultationAutoAnswer[] = ["unset", "enabled", "disabled"];
const DEFAULT_SETTINGS: TenantSettingsValues = { notificationEmail: null, consultationAutoAnswer: "unset" };

export type TenantSettingsView = { officeName: string } & TenantSettingsValues;

const isConsultationAutoAnswer = (value: unknown): value is ConsultationAutoAnswer =>
  typeof value === "string" && (CONSULTATION_AUTO_ANSWER_VALUES as readonly string[]).includes(value);

export async function getTenantSettings(
  ports: { tenantRepository: TenantRepository; tenantSettingsRepository: TenantSettingsRepository },
  input: { actor: User },
) {
  const tenantId = input.actor.tenantId;
  if (input.actor.role !== "Owner" || !tenantId) return { ok: false as const, error: "forbidden" as const };
  const tenant = await ports.tenantRepository.findTenantSummaryById(tenantId);
  if (!tenant) return { ok: false as const, error: "forbidden" as const };
  const settings = (await ports.tenantSettingsRepository.findByTenantId(tenantId)) ?? DEFAULT_SETTINGS;
  return { ok: true as const, settings: { officeName: tenant.name, ...settings } satisfies TenantSettingsView };
}

export async function updateTenantSettings(
  ports: { tenantRepository: TenantRepository; tenantSettingsRepository: TenantSettingsRepository },
  input: { actor: User; officeName: unknown; notificationEmail: unknown; consultationAutoAnswer: unknown },
) {
  const tenantId = input.actor.tenantId;
  if (input.actor.role !== "Owner" || !tenantId) return { ok: false as const, error: "forbidden" as const };
  const officeName = typeof input.officeName === "string" ? input.officeName.trim() : "";
  if (officeName === "" || officeName.length > OFFICE_NAME_MAX_LENGTH) return { ok: false as const, error: "invalid_office_name" as const };
  let notificationEmail: string | null = null;
  if (input.notificationEmail !== null) {
    const parsed = typeof input.notificationEmail === "string" ? parseEmailAddress(input.notificationEmail) : { outcome: "invalid" as const };
    if (parsed.outcome === "invalid") return { ok: false as const, error: "invalid_notification_email" as const };
    notificationEmail = parsed.email;
  }
  if (!isConsultationAutoAnswer(input.consultationAutoAnswer)) return { ok: false as const, error: "invalid_consultation_auto_answer" as const };
  const values: TenantSettingsValues = { notificationEmail, consultationAutoAnswer: input.consultationAutoAnswer };
  await ports.tenantRepository.renameTenant(tenantId, officeName);
  await ports.tenantSettingsRepository.save(tenantId, values);
  return { ok: true as const, settings: { officeName, ...values } satisfies TenantSettingsView };
}
