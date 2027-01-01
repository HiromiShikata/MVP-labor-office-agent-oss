import { useEffect, useState } from "react";
import { fetchJson } from "../../../../api/api-client";
import type { ConsultationListResponse } from "../../domain/types";
export function useConsultationList(query: string, limit: number, offset: number, status = "") {
  const [state, setState] = useState<{ data: ConsultationListResponse | null; error: Error | null; loading: boolean }>({
    data: null,
    error: null,
    loading: true,
  });
  useEffect(() => {
    let active = true;
    setState({ data: null, error: null, loading: true });
    const parameters = new URLSearchParams();
    if (status) parameters.set("status", status);
    if (query) parameters.set("q", query);
    parameters.set("limit", String(limit));
    parameters.set("offset", String(offset));
    fetchJson<ConsultationListResponse>(`/api/consultations?${parameters.toString()}`)
      .then((data) => active && setState({ data, error: null, loading: false }))
      .catch((error: unknown) => active && setState({ data: null, error: error instanceof Error ? error : new Error("Request failed"), loading: false }));
    return () => {
      active = false;
    };
  }, [query, limit, offset, status]);
  return state;
}
