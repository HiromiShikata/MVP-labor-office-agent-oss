import { Button } from "../../../../components/ui/button";
import { Card } from "../../../../components/ui/card";
import { Input } from "../../../../components/ui/input";
import { Select } from "../../../../components/ui/select";
import { PageTitle, StateMessage } from "../../../shared";
import { type ConsultationAutoAnswer, consultationAutoAnswerLabel, type TenantSettingsInput } from "../../domain/tenant-settings";

const consultationAutoAnswers: readonly ConsultationAutoAnswer[] = ["unset", "enabled", "disabled"];

type SettingsViewProperties = {
  form: TenantSettingsInput | null;
  loading: boolean;
  failed: boolean;
  errorMessage: string | null;
  onChange: (patch: Partial<TenantSettingsInput>) => void;
  onSave: () => void;
};
export function SettingsView({ form, loading, failed, errorMessage, onChange, onSave }: SettingsViewProperties) {
  return (
    <>
      <PageTitle>設定</PageTitle>
      {loading ? <StateMessage state="loading-state">読み込み中</StateMessage> : null}
      {!loading && failed ? <StateMessage state="error-state">設定を読み込めません</StateMessage> : null}
      {form ? (
        <Card className="max-w-[640px] space-y-4 p-6">
          <h2 className="text-sm font-bold">テナント</h2>
          <div className="block text-sm">
            <label htmlFor="office-name">事務所名</label>
            <Input id="office-name" className="mt-1 block w-full" value={form.officeName} onChange={(event) => onChange({ officeName: event.target.value })} />
          </div>
          <div className="block text-sm">
            <label htmlFor="notification-email">通知先メールアドレス</label>
            <Input
              id="notification-email"
              className="mt-1 block w-full"
              type="email"
              value={form.notificationEmail}
              onChange={(event) => onChange({ notificationEmail: event.target.value })}
            />
          </div>
          <div className="flex items-center justify-between gap-4 rounded-[var(--radius)] border border-slate-300 p-3 text-sm">
            <label htmlFor="consultation-auto-answer">相談の自動回答</label>
            <Select
              id="consultation-auto-answer"
              value={form.consultationAutoAnswer}
              onChange={(event) => onChange({ consultationAutoAnswer: event.target.value as ConsultationAutoAnswer })}
            >
              {consultationAutoAnswers.map((value) => (
                <option key={value} value={value}>
                  {consultationAutoAnswerLabel(value)}
                </option>
              ))}
            </Select>
          </div>
          {errorMessage ? (
            <p role="alert" className="text-sm text-[var(--color-destructive)]">
              {errorMessage}
            </p>
          ) : null}
          <Button type="button" onClick={onSave}>
            保存
          </Button>
        </Card>
      ) : null}
    </>
  );
}
