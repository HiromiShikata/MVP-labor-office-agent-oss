import { useEffect, useState } from "react";
import { fetchJson } from "../../../../api/api-client";
import { fetchPrincipal } from "../../../../api/principal";
import type { PortalProcedureResponse } from "../../domain/types";
export function usePortalProcedures(query: string, offset: number) {
  const [result, setResult] = useState<{ data?: PortalProcedureResponse; loading: boolean; error: boolean }>({ loading: true, error: false });
  useEffect(() => {
    let active = true;
    setResult({ loading: true, error: false });
    fetchPrincipal()
      .then((principal) => {
        if (!principal.clientId) throw new Error("Client identity is unavailable");
        return fetchJson<PortalProcedureResponse>(
          `/api/procedures?clientId=${encodeURIComponent(principal.clientId)}&${query ? `q=${encodeURIComponent(query)}&` : ""}limit=50&offset=${offset}`,
        );
      })
      .then((data) => active && setResult({ data, loading: false, error: false }))
      .catch(() => active && setResult({ loading: false, error: true }));
    return () => {
      active = false;
    };
  }, [query, offset]);
  return result;
}
