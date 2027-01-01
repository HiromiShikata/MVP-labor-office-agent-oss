import { useEffect, useState } from "react";
import { fetchJson } from "../../../../api/api-client";
import { toListQueryString } from "../../../../navigation/list-query";
import type { ClientListResponse } from "../../domain/types";
export function useClientList(query: string, limit: number, offset: number, refresh = 0) {
  const [result, setResult] = useState<{ data?: ClientListResponse; loading: boolean; error: boolean }>({ loading: true, error: false });
  useEffect(() => {
    if (refresh < 0) return;
    let active = true;
    setResult({ loading: true, error: false });
    fetchJson<ClientListResponse>(`/api/clients${toListQueryString({ q: query, limit, offset })}`)
      .then((data) => active && setResult({ data, loading: false, error: false }))
      .catch(() => active && setResult({ loading: false, error: true }));
    return () => {
      active = false;
    };
  }, [query, limit, offset, refresh]);
  return result;
}
