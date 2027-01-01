import { useState } from "react";
import { StateMessage } from "../shared";
import { ClientDetailView } from "./adapter/presentation/ClientDetailView";
import { useClientDetail } from "./adapter/repository/useClientDetail";
import { type ClientDetailTab, toClientDetailTab } from "./domain/types";

export function ClientDetailPage() {
  const id = window.location.pathname.split("/").at(-1) ?? "";
  const result = useClientDetail(id);
  const [tab, setTab] = useState<ClientDetailTab>(() => toClientDetailTab(new URLSearchParams(window.location.search).get("tab")));
  const selectTab = (next: ClientDetailTab) => {
    setTab(next);
    const url = new URL(window.location.href);
    if (next === "overview") url.searchParams.delete("tab");
    else url.searchParams.set("tab", next);
    window.history.replaceState({}, "", url);
  };
  if (result.loading) return <StateMessage state="loading-state">読み込み中</StateMessage>;
  if (result.error || !result.model) return <StateMessage state="error-state">顧問先を読み込めません</StateMessage>;
  return (
    <>
      <ClientDetailView model={result.model} tab={tab} onTabChange={selectTab} onSave={result.save} />
      {result.saveError ? <StateMessage state="error-state">顧問先を保存できません</StateMessage> : null}
    </>
  );
}
