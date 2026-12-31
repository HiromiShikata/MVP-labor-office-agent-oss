import { useState } from "react";
import { fetchJson } from "../../api/api-client";
import { PageTitle, StateMessage } from "../shared";
import { ProcedureListView } from "./adapter/presentation/ProcedureListView";
import { useProcedureList } from "./adapter/repository/useProcedureList";
export function ProcedureListPage() {
  const [query] = useState("");
  const [kind, setKind] = useState("");
  const [status, setStatus] = useState("");
  const [dueWithin, setDueWithin] = useState("");
  const [offset, setOffset] = useState(0);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [approvalError, setApprovalError] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const limit = 50;
  const result = useProcedureList(query, limit, offset, kind, status, dueWithin, refresh);
  const approve = async () => {
    const groups = new Map<string, string[]>();
    for (const record of (result.data?.procedures ?? []).filter((item) => selectedIds.includes(item.id))) {
      groups.set(record.clientId, [...(groups.get(record.clientId) ?? []), record.id]);
    }
    try {
      await Promise.all(
        [...groups].map(([clientId, procedureCaseIds]) =>
          fetchJson("/api/procedures/bulk-approve", {
            method: "POST",
            headers: { "content-type": "application/json", "X-Client-Id": clientId },
            body: JSON.stringify({ procedureCaseIds }),
          }),
        ),
      );
      setApprovalError(false);
      setSelectedIds([]);
      setRefresh((value) => value + 1);
    } catch {
      setApprovalError(true);
    }
  };
  return (
    <>
      <PageTitle>手続き</PageTitle>
      <ProcedureListView
        records={result.data?.procedures ?? []}
        loaded={result.data !== null}
        selectedIds={selectedIds}
        onToggle={(id) => setSelectedIds((current) => (current.includes(id) ? current.filter((selectedId) => selectedId !== id) : [...current, id]))}
        onApprove={approve}
        kind={kind}
        status={status}
        dueWithin={dueWithin}
        onFilterChange={(field, value) => {
          if (field === "kind") setKind(value);
          if (field === "status") setStatus(value);
          if (field === "dueWithin") setDueWithin(value);
          setOffset(0);
        }}
        offset={offset}
        limit={limit}
        total={result.data?.total ?? 0}
        onOffsetChange={setOffset}
      />
      {result.loading ? <StateMessage state="loading-state">読み込み中</StateMessage> : null}
      {result.error ? <StateMessage state="error-state">手続きを読み込めません</StateMessage> : null}
      {approvalError ? <StateMessage state="error-state">手続きを承認できません</StateMessage> : null}
    </>
  );
}
