import { fetchJson } from "../../../../api/api-client";
import type { TenantSettingsInput } from "../../domain/tenant-settings";

type TenantSettingsResponse = { officeName: string; notificationEmail: string | null; consultationAutoAnswer: TenantSettingsInput["consultationAutoAnswer"] };

const toInput = (settings: TenantSettingsResponse): TenantSettingsInput => ({
  officeName: settings.officeName,
  notificationEmail: settings.notificationEmail ?? "",
  consultationAutoAnswer: settings.consultationAutoAnswer,
});

export async function getTenantSettings(): Promise<TenantSettingsInput> {
  return toInput(await fetchJson<TenantSettingsResponse>("/api/tenant/settings"));
}

export async function updateTenantSettings(input: TenantSettingsInput): Promise<TenantSettingsInput> {
  const notificationEmail = input.notificationEmail.trim();
  const saved = await fetchJson<TenantSettingsResponse>("/api/tenant/settings", {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      officeName: input.officeName.trim(),
      notificationEmail: notificationEmail === "" ? null : notificationEmail,
      consultationAutoAnswer: input.consultationAutoAnswer,
    }),
  });
  return toInput(saved);
}
