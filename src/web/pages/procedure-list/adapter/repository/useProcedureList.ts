import { useEffect, useState } from "react";
import { fetchJson } from "../../../../api/api-client";
import type { ProcedureListResponse } from "../../domain/types";
export function useProcedureList(query: string, limit: number, offset: number, kind = "", status = "", dueWithin = "", refresh = 0) {
  const [state, setState] = useState<{ data: ProcedureListResponse | null; error: Error | null; loading: boolean }>({ data: null, error: null, loading: true });
  useEffect(() => {
    let active = true;
    if (refresh < 0) return;
    setState((current) => ({ ...current, error: null, loading: current.data === null }));
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    if (kind) params.set("kind", kind);
    if (status) params.set("status", status);
    if (dueWithin) params.set("dueWithin", dueWithin);
    params.set("limit", String(limit));
    params.set("offset", String(offset));
    fetchJson<ProcedureListResponse>(`/api/procedures?${params}`)
      .then((data) => active && setState({ data, error: null, loading: false }))
      .catch((error: unknown) => active && setState({ data: null, error: error instanceof Error ? error : new Error("Request failed"), loading: false }));
    return () => {
      active = false;
    };
  }, [query, limit, offset, kind, status, dueWithin, refresh]);
  return state;
}
