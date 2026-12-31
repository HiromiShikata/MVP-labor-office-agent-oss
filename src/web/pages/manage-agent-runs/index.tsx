import { useState } from "react";
import { PageTitle, StateMessage } from "../shared";
import { AgentRunsView } from "./adapter/presentation/AgentRunsView";
import { useAgentRuns } from "./adapter/repository/useAgentRuns";

const limit = 20;

export function ManageAgentRunsPage() {
  const [offset, setOffset] = useState(() => Number(new URLSearchParams(window.location.search).get("offset") ?? 0));
  const result = useAgentRuns(limit, offset);
  const changeOffset = (value: number) => {
    setOffset(value);
    const url = new URL(window.location.href);
    url.searchParams.set("offset", String(value));
    window.history.replaceState({}, "", url);
  };
  return (
    <>
      <PageTitle>AI 利用記録</PageTitle>
      {result.loading ? (
        <StateMessage state="loading-state">読み込み中</StateMessage>
      ) : result.failed ? (
        <StateMessage state="error-state">AI 利用記録を読み込めません</StateMessage>
      ) : (
        <AgentRunsView records={result.data?.agentRuns ?? []} offset={offset} limit={limit} total={result.data?.total ?? 0} onOffsetChange={changeOffset} />
      )}
    </>
  );
}
