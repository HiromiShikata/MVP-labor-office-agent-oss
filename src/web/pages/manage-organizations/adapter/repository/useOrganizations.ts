import { useCallback, useEffect, useRef, useState } from "react";
import type { ClientOption, OrganizationRecord } from "../../domain/organization";
import { listClientOptions, listOrganizations } from "./organizationRepository";

export function useOrganizations({ list, clients: withClients }: { list: boolean; clients: boolean }) {
  const [state, setState] = useState<{ organizations: OrganizationRecord[]; clients: ClientOption[]; loading: boolean; failed: boolean }>({
    organizations: [],
    clients: [],
    loading: list,
    failed: false,
  });
  const requestSequence = useRef(0);
  const load = useCallback(() => {
    const sequence = ++requestSequence.current;
    Promise.all([list ? listOrganizations() : Promise.resolve([]), withClients ? listClientOptions() : Promise.resolve([])])
      .then(([organizations, clients]) => {
        if (sequence === requestSequence.current) setState({ organizations, clients, loading: false, failed: false });
      })
      .catch(() => {
        if (sequence === requestSequence.current) setState({ organizations: [], clients: [], loading: false, failed: true });
      });
  }, [list, withClients]);
  useEffect(() => {
    load();
  }, [load]);
  return { ...state, reload: load };
}
