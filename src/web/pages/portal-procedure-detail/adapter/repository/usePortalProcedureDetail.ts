import { useEffect, useState } from "react";
import { fetchJson } from "../../../../api/api-client";
import type { PortalProcedureDetail } from "../../domain/types";

type ProcedureResponse = {
  procedureCase: Omit<PortalProcedureDetail, "deadlineRule" | "information">;
  deadlineRule: string | null;
  information: PortalProcedureDetail["information"];
};

export function usePortalProcedureDetail(id: string, refresh: number) {
  const [result, setResult] = useState<{ data?: PortalProcedureDetail; error: boolean }>({ error: false });
  useEffect(() => {
    let active = true;
    if (refresh < 0) return;
    fetchJson<ProcedureResponse>(`/api/procedures/${encodeURIComponent(id)}`)
      .then(
        (response) =>
          active && setResult({ data: { ...response.procedureCase, deadlineRule: response.deadlineRule, information: response.information }, error: false }),
      )
      .catch(() => active && setResult({ error: true }));
    return () => {
      active = false;
    };
  }, [id, refresh]);
  return result;
}
