import { useEffect, useState } from "react";
import { fetchJson } from "../../../../api/api-client";
import type { PortalConsultationDetail } from "../../domain/types";

export function usePortalConsultationDetail(id: string) {
  const [result, setResult] = useState<{ data?: PortalConsultationDetail; error: boolean }>({ error: false });
  useEffect(() => {
    let active = true;
    fetchJson<{ consultation: PortalConsultationDetail }>(`/api/consultations/${encodeURIComponent(id)}`)
      .then((response) => active && setResult({ data: response.consultation, error: false }))
      .catch(() => active && setResult({ error: true }));
    return () => {
      active = false;
    };
  }, [id]);
  return result;
}
