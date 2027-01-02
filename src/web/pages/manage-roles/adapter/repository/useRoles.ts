import { useEffect, useState } from "react";
import type { RoleRecord } from "../../domain/role";
import { listRoles } from "./roleRepository";

export function useRoles() {
  const [state, setState] = useState<{ roles: RoleRecord[]; loading: boolean; failed: boolean }>({ roles: [], loading: true, failed: false });
  useEffect(() => {
    let active = true;
    listRoles()
      .then((roles) => active && setState({ roles, loading: false, failed: false }))
      .catch(() => active && setState({ roles: [], loading: false, failed: true }));
    return () => {
      active = false;
    };
  }, []);
  return { ...state, setRoles: (roles: RoleRecord[]) => setState((current) => ({ ...current, roles })) };
}
