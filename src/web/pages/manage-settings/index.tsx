import { useEffect, useState } from "react";
import { apiErrorMessage } from "../../api/api-error-message";
import { SettingsView } from "./adapter/presentation/SettingsView";
import { updateTenantSettings } from "./adapter/repository/tenantSettingsRepository";
import { useTenantSettings } from "./adapter/repository/useTenantSettings";
import { type TenantSettingsInput, validateTenantSettingsInput } from "./domain/tenant-settings";

export function ManageSettingsPage() {
  const { settings, failed, setSettings } = useTenantSettings();
  const [form, setForm] = useState<TenantSettingsInput | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  useEffect(() => {
    setForm(settings);
  }, [settings]);
  const save = async () => {
    if (form === null) return;
    const error = validateTenantSettingsInput(form);
    if (error) {
      setErrorMessage(error);
      return;
    }
    try {
      const saved = await updateTenantSettings(form);
      setSettings(saved);
      setErrorMessage(null);
    } catch (saveError) {
      setErrorMessage(apiErrorMessage(saveError, "設定を保存できません"));
    }
  };
  return (
    <SettingsView
      form={form}
      loading={settings === null && !failed}
      failed={failed}
      errorMessage={errorMessage}
      onChange={(patch) => setForm((current) => (current === null ? current : { ...current, ...patch }))}
      onSave={save}
    />
  );
}
