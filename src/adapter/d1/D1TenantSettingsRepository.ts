import type {
  ConsultationAutoAnswer,
  TenantSettingsRepository,
  TenantSettingsValues,
} from "../../domain/usecase/adapter-interface/repository/tenant-settings-repository";

type Row = { notification_email: string | null; consultation_auto_answer: ConsultationAutoAnswer };

export class D1TenantSettingsRepository implements TenantSettingsRepository {
  constructor(private readonly db: D1Database) {}
  async findByTenantId(tenantId: string): Promise<TenantSettingsValues | null> {
    const row = await this.db.prepare("SELECT notification_email,consultation_auto_answer FROM tenant_settings WHERE tenant_id=?").bind(tenantId).first<Row>();
    return row ? { notificationEmail: row.notification_email, consultationAutoAnswer: row.consultation_auto_answer } : null;
  }
  async save(tenantId: string, values: TenantSettingsValues): Promise<void> {
    await this.db
      .prepare(
        "INSERT INTO tenant_settings(tenant_id,notification_email,consultation_auto_answer) VALUES(?,?,?) ON CONFLICT(tenant_id) DO UPDATE SET notification_email=excluded.notification_email, consultation_auto_answer=excluded.consultation_auto_answer",
      )
      .bind(tenantId, values.notificationEmail, values.consultationAutoAnswer)
      .run();
  }
}
