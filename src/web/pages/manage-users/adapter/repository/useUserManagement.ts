import { useCallback, useEffect, useState } from "react";
import type { ClientChoice, OrganizationOption, RoleOption, UserRecord } from "../../domain/user";
import { listAssignableClients, listOrganizations, listRoles, listUsers } from "./userManagementRepository";

type UserManagementData = { users: UserRecord[]; roles: RoleOption[]; organizations: OrganizationOption[]; clients: ClientChoice[] };
export type UserManagementSources = { users: boolean; roles: boolean; organizations: boolean; clients: boolean };

const empty: UserManagementData = { users: [], roles: [], organizations: [], clients: [] };

export function useUserManagement({ users: withUsers, roles: withRoles, organizations: withOrganizations, clients: withClients }: UserManagementSources) {
  const [data, setData] = useState<UserManagementData>(empty);
  const [loading, setLoading] = useState(withUsers);
  const [failed, setFailed] = useState(false);
  const load = useCallback(() => {
    setLoading(withUsers);
    Promise.all([
      withUsers ? listUsers() : Promise.resolve([]),
      withRoles ? listRoles() : Promise.resolve([]),
      withOrganizations ? listOrganizations() : Promise.resolve([]),
      withClients ? listAssignableClients() : Promise.resolve([]),
    ])
      .then(([users, roles, organizations, clients]) => {
        setData({ users, roles, organizations, clients });
        setFailed(false);
      })
      .catch(() => setFailed(true))
      .finally(() => setLoading(false));
  }, [withUsers, withRoles, withOrganizations, withClients]);
  useEffect(() => {
    load();
  }, [load]);
  return { ...data, loading, failed, reload: load };
}
