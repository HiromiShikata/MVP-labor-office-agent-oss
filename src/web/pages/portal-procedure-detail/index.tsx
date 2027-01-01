import { useState } from "react";
import { fetchJson } from "../../api/api-client";
import { StateMessage } from "../shared";
import { PortalProcedureDetailView } from "./adapter/presentation/PortalProcedureDetailView";
import { usePortalProcedureDetail } from "./adapter/repository/usePortalProcedureDetail";

export function PortalProcedureDetailPage() {
  const id = decodeURIComponent(window.location.pathname.split("/").pop() ?? "");
  const [refresh, setRefresh] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const { data, error } = usePortalProcedureDetail(id, refresh);
  if (error) return <StateMessage state="error-state">手続きを読み込めません</StateMessage>;
  if (!data) return <StateMessage state="loading-state">読み込み中</StateMessage>;
  const answer = async (answers: Record<string, string>) => {
    if (Object.keys(answers).length === 0) return setErrorMessage("不足している情報を入力してください");
    try {
      await fetchJson(`/api/procedures/${encodeURIComponent(id)}/answer`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ answers }),
      });
      setErrorMessage(null);
      setRefresh((value) => value + 1);
    } catch {
      setErrorMessage("回答を保存できません");
    }
  };
  return <PortalProcedureDetailView key={refresh} procedure={data} onAnswer={answer} errorMessage={errorMessage} />;
}
