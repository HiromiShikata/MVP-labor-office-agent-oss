import { useEffect, useState } from "react";
import type { AuditEventRecord } from "../../domain/types";
import { fetchAuditEvents } from "./fetch-audit-events";

export type AuditEventsState = { status: "loading" } | { status: "error" } | { status: "ready"; events: AuditEventRecord[] };

export function useAuditEvents(limit: number, offset: number, enabled: boolean): AuditEventsState {
  const [state, setState] = useState<AuditEventsState>({ status: "loading" });
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    setState({ status: "loading" });
    fetchAuditEvents(limit, offset)
      .then((response) => active && setState({ status: "ready", events: response.events }))
      .catch(() => active && setState({ status: "error" }));
    return () => {
      active = false;
    };
  }, [limit, offset, enabled]);
  return state;
}
