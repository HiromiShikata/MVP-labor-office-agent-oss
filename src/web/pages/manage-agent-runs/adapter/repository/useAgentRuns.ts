import { useEffect, useState } from "react";
import { fetchJson } from "../../../../api/api-client";
import type { AgentRunResponse } from "../../domain/agent-run";

export function useAgentRuns(limit: number, offset: number) {
  const [result, setResult] = useState<{ data?: AgentRunResponse; loading: boolean; failed: boolean }>({ loading: true, failed: false });
  useEffect(() => {
    let active = true;
    setResult({ loading: true, failed: false });
    fetchJson<AgentRunResponse>(`/api/agent-runs?limit=${limit}&offset=${offset}`)
      .then((data) => active && setResult({ data, loading: false, failed: false }))
      .catch(() => active && setResult({ loading: false, failed: true }));
    return () => {
      active = false;
    };
  }, [limit, offset]);
  return result;
}
