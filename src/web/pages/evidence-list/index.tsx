import { useState } from "react";
import { PageTitle, SearchBox, StateMessage } from "../shared";
import { EvidenceListView } from "./adapter/presentation/EvidenceListView";
import { useEvidenceList } from "./adapter/repository/useEvidenceList";
export function EvidenceListPage() {
  const [query, setQuery] = useState("");
  const [offset, setOffset] = useState(Number(new URLSearchParams(window.location.search).get("offset") ?? 0));
  const [selected, setSelected] = useState<string | null>(null);
  const result = useEvidenceList(query, offset, selected);
  const select = (id: string) => {
    setSelected(id);
    const next = new URL(window.location.href);
    next.searchParams.set("selected", id);
    window.history.replaceState({}, "", next);
  };
  return (
    <>
      <PageTitle>根拠</PageTitle>
      <SearchBox
        label="根拠を検索"
        className="mb-6 text-sm leading-5"
        inputClassName="mt-px !h-8 !bg-transparent"
        value={query}
        onChange={(value) => {
          setQuery(value);
          setSelected(null);
          setOffset(0);
          const next = new URL(window.location.href);
          if (value) next.searchParams.set("q", value);
          else next.searchParams.delete("q");
          next.searchParams.delete("selected");
          window.history.replaceState({}, "", next);
        }}
      />
      {result.loading ? (
        <StateMessage state="loading-state">読み込み中</StateMessage>
      ) : result.error ? (
        <StateMessage state="error-state">根拠資料を読み込めません</StateMessage>
      ) : (
        <EvidenceListView
          records={result.records}
          selected={result.detail}
          onSelect={select}
          offset={offset}
          total={result.total}
          onOffsetChange={(value) => {
            setOffset(value);
            const next = new URL(window.location.href);
            next.searchParams.set("offset", String(value));
            window.history.replaceState({}, "", next);
          }}
        />
      )}
    </>
  );
}
