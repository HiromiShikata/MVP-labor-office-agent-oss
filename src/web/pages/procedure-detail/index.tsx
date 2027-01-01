import { StateMessage } from "../shared";
import { ProcedureDetailView } from "./adapter/presentation/ProcedureDetailView";
import { useProcedureDetail } from "./adapter/repository/useProcedureDetail";

export function ProcedureDetailPage() {
  const id = window.location.pathname.split("/").pop() ?? "";
  const clientId = new URLSearchParams(window.location.search).get("clientId");
  const { model, error, approvalError, approve, saveError, saveLeaveDate } = useProcedureDetail(id, clientId);
  if (error) return <StateMessage state="error-state">手続きを読み込めません</StateMessage>;
  if (!model) return <StateMessage state="loading-state">読み込み中</StateMessage>;
  return (
    <>
      <ProcedureDetailView model={model} onApprove={approve} onSaveLeaveDate={saveLeaveDate} />
      {approvalError ? <StateMessage state="error-state">手続きを承認できません</StateMessage> : null}
      {saveError ? <StateMessage state="error-state">退社日を保存できません</StateMessage> : null}
    </>
  );
}
