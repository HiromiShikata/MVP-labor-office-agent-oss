export type ConsultationAutoAnswer = "unset" | "enabled" | "disabled";
export type TenantSettingsValues = { notificationEmail: string | null; consultationAutoAnswer: ConsultationAutoAnswer };
export interface TenantSettingsRepository {
  findByTenantId(tenantId: string): Promise<TenantSettingsValues | null>;
  save(tenantId: string, values: TenantSettingsValues): Promise<void>;
}
