import { useEffect, useState } from "react";
import { fetchJson } from "../../../../api/api-client";
import { fetchPrincipal } from "../../../../api/principal";
import type { GrantCandidateRecord } from "../../domain/types";
export function useGrantCandidateList(clientId: string | null, refresh = 0) {
  const [result, setResult] = useState<{ data?: GrantCandidateRecord[]; loading: boolean; error: boolean }>({ loading: true, error: false });
  useEffect(() => {
    let active = true;
    if (refresh < 0) return;
    setResult({ loading: true, error: false });
    const list = (path: string) => fetchJson<{ candidates: GrantCandidateRecord[] }>(path);
    const request = clientId
      ? list(`/api/grant-candidates?clientId=${encodeURIComponent(clientId)}`)
      : fetchPrincipal().then(() => list("/api/grant-candidates"));
    request
      .then((data) => active && setResult({ data: data.candidates, loading: false, error: false }))
      .catch((error: unknown) => {
        if (!active) return;
        if (error instanceof Error && error.message === "Request failed: 403") setResult({ data: [], loading: false, error: false });
        else setResult({ loading: false, error: true });
      });
    return () => {
      active = false;
    };
  }, [clientId, refresh]);
  return result;
}
