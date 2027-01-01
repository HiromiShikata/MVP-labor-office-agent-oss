import { useState } from "react";
import { PageTitle, StateMessage } from "../shared";
import { AuditLogView } from "./adapter/presentation/AuditLogView";
import { useAuditEvents } from "./adapter/repository/useAuditEvents";
import { AUDIT_LOG_PAGE_SIZE, parseAuditLogOffset } from "./domain/types";

export function AuditLogPage({ canView }: { canView: boolean }) {
  const [offset, setOffset] = useState(() => parseAuditLogOffset(new URLSearchParams(window.location.search).get("offset")));
  const state = useAuditEvents(AUDIT_LOG_PAGE_SIZE, offset, canView);
  const changeOffset = (nextOffset: number) => {
    setOffset(nextOffset);
    const url = new URL(window.location.href);
    url.searchParams.set("offset", String(nextOffset));
    window.history.replaceState({}, "", url);
  };
  if (!canView) {
    return (
      <>
        <PageTitle>監査ログ</PageTitle>
        <StateMessage state="empty-state">この画面は Owner だけが見られます</StateMessage>
      </>
    );
  }
  return (
    <>
      <PageTitle>監査ログ</PageTitle>
      <AuditLogView state={state} offset={offset} limit={AUDIT_LOG_PAGE_SIZE} onOffsetChange={changeOffset} />
    </>
  );
}
