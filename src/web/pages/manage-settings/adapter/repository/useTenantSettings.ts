import { useEffect, useState } from "react";
import type { TenantSettingsInput } from "../../domain/tenant-settings";
import { getTenantSettings } from "./tenantSettingsRepository";

export function useTenantSettings() {
  const [state, setState] = useState<{ settings: TenantSettingsInput | null; failed: boolean }>({ settings: null, failed: false });
  useEffect(() => {
    let active = true;
    getTenantSettings()
      .then((settings) => active && setState({ settings, failed: false }))
      .catch(() => active && setState({ settings: null, failed: true }));
    return () => {
      active = false;
    };
  }, []);
  return { ...state, setSettings: (settings: TenantSettingsInput) => setState({ settings, failed: false }) };
}
