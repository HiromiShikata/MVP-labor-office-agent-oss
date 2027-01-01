import { useState } from "react";
import { TabsList, TabsTrigger } from "../../components/ui/tabs";
import { PageTitle, SearchBox, StateMessage } from "../shared";
import { ConsultationListView } from "./adapter/presentation/ConsultationListView";
import { useConsultationList } from "./adapter/repository/useConsultationList";
export function ConsultationListPage() {
  const parameters =
    window.location.pathname === "/" || window.location.pathname === "/admin/consultations"
      ? new URLSearchParams(window.location.search)
      : new URLSearchParams();
  const [query, setQuery] = useState(parameters.get("q") ?? "");
  const [offset, setOffset] = useState(Number(parameters.get("offset") ?? 0));
  const [status, setStatus] = useState(parameters.get("status") ?? "needs_review");
  const limit = 50;
  const result = useConsultationList(query, limit, offset, status);
  const updateUrl = (nextQuery: string, nextOffset: number, nextStatus = status) => {
    const url = new URL(window.location.href);
    if (nextQuery) url.searchParams.set("q", nextQuery);
    else url.searchParams.delete("q");
    url.searchParams.set("offset", String(nextOffset));
    if (nextStatus) url.searchParams.set("status", nextStatus);
    else url.searchParams.delete("status");
    window.history.replaceState({}, "", url);
  };
  return (
    <>
      <PageTitle>相談</PageTitle>
      {result.loading || result.error ? (
        <SearchBox
          value={query}
          onChange={(value) => {
            setQuery(value);
            setOffset(0);
            updateUrl(value, 0);
          }}
        />
      ) : null}
      <TabsList className="flex w-full">
        {[
          ["needs_review", "確認待ち"],
          ["auto_answered", "自動回答済み"],
          ["replied", "返信済み"],
        ].map(([value, label]) => (
          <TabsTrigger
            aria-selected={status === value}
            className="flex-1 px-2 md:px-3"
            key={value}
            onClick={() => {
              setStatus(value);
              setOffset(0);
              updateUrl(query, 0, value);
            }}
          >
            {label}
            {result.data?.statusCounts ? ` ${result.data.statusCounts[value as "needs_review" | "auto_answered" | "replied"]}` : ""}
          </TabsTrigger>
        ))}
      </TabsList>
      {result.loading ? (
        <StateMessage state="loading-state">読み込み中</StateMessage>
      ) : result.error ? (
        <StateMessage state="error-state">相談を読み込めません</StateMessage>
      ) : (
        <ConsultationListView
          records={result.data?.consultations ?? []}
          query={query}
          onQueryChange={(value) => {
            setQuery(value);
            setOffset(0);
            updateUrl(value, 0);
          }}
          offset={offset}
          limit={limit}
          total={result.data?.total ?? 0}
          onOffsetChange={(value) => {
            setOffset(value);
            updateUrl(query, value);
          }}
        />
      )}
    </>
  );
}
