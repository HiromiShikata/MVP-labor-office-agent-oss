import { useEffect, useRef, useState } from "react";
import { fetchJson } from "../../../../api/api-client";
import { fetchPrincipal } from "../../../../api/principal";
import type { PortalEmployeeResponse } from "../../domain/types";
export function usePortalEmployees(offset: number, refresh: number) {
  const [result, setResult] = useState<{ data?: PortalEmployeeResponse; clientId?: string; loading: boolean; error: boolean }>({ loading: true, error: false });
  const clientIdRef = useRef<string | null>(null);
  useEffect(() => {
    let active = true;
    if (refresh < 0) return;
    setResult({ loading: true, error: false });
    (clientIdRef.current
      ? Promise.resolve(clientIdRef.current)
      : fetchPrincipal().then((principal) => {
          if (!principal.clientId) throw new Error("Client identity is unavailable");
          clientIdRef.current = principal.clientId;
          return principal.clientId;
        })
    )
      .then((clientId) => {
        if (active) setResult((current) => ({ ...current, clientId, loading: true, error: false }));
        return fetchJson<PortalEmployeeResponse>(`/api/employees?clientId=${encodeURIComponent(clientId)}&limit=50&offset=${offset}`).then((data) => ({
          data,
          clientId,
        }));
      })
      .then((resultData) => active && setResult({ ...resultData, loading: false, error: false }))
      .catch(() => active && setResult({ loading: false, error: true }));
    return () => {
      active = false;
    };
  }, [offset, refresh]);
  return result;
}
