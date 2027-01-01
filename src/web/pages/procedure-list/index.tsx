import { useState } from "react";
import { can, useSession } from "../../session/permissions";
import { portalProcedureStatus } from "../portal-status/portal-status-labels";
import { procedureKindLabel } from "../procedure-detail/domain/procedure-kind-label";
import { PageTitle, StateMessage } from "../shared";
import { ProcedureListView } from "./adapter/presentation/ProcedureListView";
import { useProcedureList } from "./adapter/repository/useProcedureList";
export function ProcedureListPage() {
  const session = useSession();
  const canView = can(session, "procedure-draft-edit") || can(session, "procedure-approve");
  const canApprove = can(session, "procedure-approve");
  const [query] = useState("");
  const [kind, setKind] = useState("");
  const [status, setStatus] = useState("");
  const [dueWithin, setDueWithin] = useState("");
  const [offset, setOffset] = useState(0);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [approvalFailures, setApprovalFailures] = useState<string[]>([]);
  const [refresh, setRefresh] = useState(0);
  const limit = 50;
  const result = useProcedureList(query, limit, offset, kind, status, dueWithin, refresh);
  if (!canView) return null;
  const approve = async () => {
    const groups = new Map<string, string[]>();
    for (const record of (result.data?.procedures ?? []).filter((item) => selectedIds.includes(item.id))) {
      groups.set(record.clientId, [...(groups.get(record.clientId) ?? []), record.id]);
    }
    try {
      const responses = await Promise.all(
        [...groups].map(async ([clientId, procedureCaseIds]) => {
          const response = await globalThis.fetch("/api/procedures/bulk-approve", {
            method: "POST",
            headers: { "content-type": "application/json", "X-Client-Id": clientId },
            body: JSON.stringify({ procedureCaseIds }),
          });
          const body = (await response.json().catch(() => null)) as { results?: Array<{ procedureCaseId: string; error?: string }> } | null;
          if (!response.ok && !body?.results) throw new Error(`Request failed: ${response.status}`);
          return body?.results ?? [];
        }),
      );
      const failedIds = responses
        .flat()
        .filter((result) => result.error)
        .map((result) => result.procedureCaseId);
      const failedRecords = (result.data?.procedures ?? []).filter((record) => failedIds.includes(record.id));
      setApprovalFailures(
        failedRecords.map(
          (record) =>
            `${record.employeeName ? `${record.employeeName}の` : ""}${procedureKindLabel(record.kind)}（${portalProcedureStatus(record.status).label}）`,
        ),
      );
      setSelectedIds([]);
      setRefresh((value) => value + 1);
    } catch {
      setApprovalFailures(["手続きの承認に失敗しました"]);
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
        canApprove={canApprove}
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
      {approvalFailures.length > 0 ? (
        <div role="alert">
          <StateMessage state="error-state">
            <p>承認できない手続き</p>
            <ul>
              {approvalFailures.map((failure) => (
                <li key={failure}>{failure}</li>
              ))}
            </ul>
          </StateMessage>
        </div>
      ) : null}
    </>
  );
}
