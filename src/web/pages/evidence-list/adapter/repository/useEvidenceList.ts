import { useEffect, useState } from "react";
import { fetchJson } from "../../../../api/api-client";
import { toListQueryString } from "../../../../navigation/list-query";
import type { EvidenceRecord } from "../../domain/types";
export function useEvidenceList(query: string, offset: number, selected: string | null) {
  const [result, setResult] = useState<{ records: EvidenceRecord[]; total: number; detail?: EvidenceRecord; loading: boolean; error: boolean }>({
    records: [],
    total: 0,
    loading: true,
    error: false,
  });
  useEffect(() => {
    let active = true;
    setResult((current) => ({ ...current, loading: true, error: false }));
    fetchJson<{ evidence: EvidenceRecord[]; total: number }>(`/api/evidence${toListQueryString({ q: query, limit: 50, offset })}`)
      .catch(() => fetchJson<{ evidence: EvidenceRecord[]; total: number }>(`/api/evidence${toListQueryString({ q: query, kind: "law", limit: 50, offset })}`))
      .then((data) => active && setResult({ records: data.evidence, total: data.total, loading: false, error: false }))
      .catch(() => active && setResult((current) => ({ ...current, loading: false, error: true })));
    return () => {
      active = false;
    };
  }, [query, offset]);
  useEffect(() => {
    if (!selected) {
      setResult((current) => ({ ...current, detail: undefined }));
      return;
    }
    let active = true;
    fetchJson<{ evidence: EvidenceRecord }>(`/api/evidence/${encodeURIComponent(selected)}`)
      .then((data) => active && setResult((current) => ({ ...current, detail: data.evidence })))
      .catch(() => active && setResult((current) => ({ ...current, error: true })));
    return () => {
      active = false;
    };
  }, [selected]);
  return result;
}
