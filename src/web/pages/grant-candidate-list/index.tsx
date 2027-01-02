import { useEffect, useState } from "react";
import { fetchJson } from "../../api/api-client";
import { can, useSession } from "../../session/permissions";
import { PageTitle, Pagination } from "../shared";
import { GrantCandidateListView } from "./adapter/presentation/GrantCandidateListView";
import { useGrantCandidateList } from "./adapter/repository/useGrantCandidateList";
import type { GrantCourseRecord } from "./domain/types";
export function GrantCandidateListPage() {
  const session = useSession();
  const canView = can(session, "subsidy-candidate-view-update");
  const canGenerate = can(session, "subsidy-candidate-view-update");
  const clientId = new URLSearchParams(window.location.search).get("clientId");
  const [courses, setCourses] = useState<GrantCourseRecord[]>([]);
  const [courseTotal, setCourseTotal] = useState(0);
  const [query, setQuery] = useState(new URLSearchParams(window.location.search).get("q") ?? "");
  const [offset, setOffset] = useState(Number(new URLSearchParams(window.location.search).get("offset") ?? 0));
  const [activeTab, setActiveTab] = useState<"candidates" | "courses">("candidates");
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  useEffect(() => {
    const parameters = query ? `q=${encodeURIComponent(query)}&limit=50&offset=${offset}` : `limit=50&offset=${offset}`;
    fetchJson<{ grantCourses: GrantCourseRecord[]; total: number }>(`/api/grant-courses?${parameters}`)
      .then((data) => {
        setCourses(data.grantCourses);
        setCourseTotal(data.total);
        setLoading(false);
      })
      .catch(() => {
        setError(true);
        setLoading(false);
      });
  }, [query, offset]);
  const result = useGrantCandidateList(canView ? clientId : null, refresh);
  const generate = async () => {
    if (!canGenerate || clientId === null) return;
    await fetchJson("/api/grant-candidates/generate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ clientId }) });
    setRefresh((value) => value + 1);
  };
  return (
    <>
      <PageTitle>助成金候補</PageTitle>
      <GrantCandidateListView
        records={result.data ?? []}
        courses={courses}
        onGenerate={generate}
        showGenerateButton={clientId !== null && canGenerate}
        query={query}
        activeTab={activeTab}
        onQueryChange={(value) => {
          setQuery(value);
          setOffset(0);
          const url = new URL(window.location.href);
          if (value) url.searchParams.set("q", value);
          else url.searchParams.delete("q");
          url.searchParams.set("offset", "0");
          window.history.replaceState({}, "", url);
        }}
        onTabChange={setActiveTab}
        candidateLoading={result.loading}
        candidateError={result.error}
        courseLoading={loading}
        courseError={error}
      />
      {activeTab === "courses" && !loading && !error ? (
        <Pagination
          offset={offset}
          limit={50}
          total={courseTotal}
          onChange={(value) => {
            setOffset(value);
            const url = new URL(window.location.href);
            url.searchParams.set("offset", String(value));
            window.history.replaceState({}, "", url);
          }}
        />
      ) : null}
    </>
  );
}
