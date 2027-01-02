import { useEffect, useState } from "react";
import type { TenantRecord } from "../../domain/tenant";
import { listTenants } from "./tenantRepository";

export function useTenants() {
  const [state, setState] = useState<{ tenants: TenantRecord[]; loading: boolean; failed: boolean }>({ tenants: [], loading: true, failed: false });
  useEffect(() => {
    let active = true;
    listTenants()
      .then((tenants) => active && setState({ tenants, loading: false, failed: false }))
      .catch(() => active && setState({ tenants: [], loading: false, failed: true }));
    return () => {
      active = false;
    };
  }, []);
  return { ...state, setTenants: (tenants: TenantRecord[]) => setState((current) => ({ ...current, tenants })) };
}
