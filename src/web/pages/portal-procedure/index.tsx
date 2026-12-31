import { useState } from "react";
import { PageTitle, StateMessage } from "../shared";
import { PortalProcedureView } from "./adapter/presentation/PortalProcedureView";
import { usePortalProcedures } from "./adapter/repository/usePortalProcedures";
export function PortalProcedurePage() {
  const [query, setQuery] = useState("");
  const [offset, setOffset] = useState(0);
  const result = usePortalProcedures(query, offset);
  return (
    <>
      <PageTitle>手続き</PageTitle>
      {result.loading ? (
        <StateMessage state="loading-state">読み込み中</StateMessage>
      ) : result.error ? (
        <StateMessage state="error-state">手続きを読み込めません</StateMessage>
      ) : (
        <PortalProcedureView
          records={result.data?.procedures ?? []}
          query={query}
          onQueryChange={(value) => {
            setQuery(value);
            setOffset(0);
          }}
          offset={offset}
          total={result.data?.total ?? 0}
          onOffsetChange={setOffset}
        />
      )}
    </>
  );
}
