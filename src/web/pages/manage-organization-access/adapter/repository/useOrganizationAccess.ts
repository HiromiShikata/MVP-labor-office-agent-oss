import { useEffect, useState } from "react";
import type { OrganizationRecord } from "../../../manage-organizations/domain/organization";
import type { AccessUser } from "../../domain/organizationAccess";
import { listAccessUsers, listOrganizations } from "./organizationAccessRepository";

export function useOrganizationAccess() {
  const [state, setState] = useState<{ users: AccessUser[]; organizations: OrganizationRecord[]; loading: boolean; failed: boolean }>({
    users: [],
    organizations: [],
    loading: true,
    failed: false,
  });
  useEffect(() => {
    let active = true;
    Promise.all([listAccessUsers(), listOrganizations()])
      .then(([users, organizations]) => active && setState({ users, organizations, loading: false, failed: false }))
      .catch(() => active && setState({ users: [], organizations: [], loading: false, failed: true }));
    return () => {
      active = false;
    };
  }, []);
  return { ...state, setOrganizations: (organizations: OrganizationRecord[]) => setState((current) => ({ ...current, organizations })) };
}
