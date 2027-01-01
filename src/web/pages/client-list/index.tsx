import { useState } from "react";
import { fetchJson } from "../../api/api-client";
import { Button } from "../../components/ui/button";
import { PageTitle, SearchBox, StateMessage } from "../shared";
import { ClientListView } from "./adapter/presentation/ClientListView";
import { useClientList } from "./adapter/repository/useClientList";
import type { ClientRecord } from "./domain/types";
export function ClientListPage() {
  const parameters = window.location.pathname === "/admin/clients" ? new URLSearchParams(window.location.search) : new URLSearchParams();
  const [query, setQuery] = useState(parameters.get("q") ?? "");
  const [offset, setOffset] = useState(Number(parameters.get("offset") ?? 0));
  const [refresh, setRefresh] = useState(0);
  const [registrationError, setRegistrationError] = useState(false);
  const [showRegistration, setShowRegistration] = useState(false);
  const limit = 50;
  const result = useClientList(query, limit, offset, refresh);
  const register = async (record: Omit<ClientRecord, "id">) => {
    try {
      await fetchJson("/api/clients", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(record) });
      setRegistrationError(false);
      setQuery("");
      setOffset(0);
      setRefresh((value) => value + 1);
    } catch {
      setRegistrationError(true);
    }
  };
  const updateUrl = (nextQuery: string, nextOffset: number) => {
    const url = new URL(window.location.href);
    if (nextQuery) url.searchParams.set("q", nextQuery);
    else url.searchParams.delete("q");
    url.searchParams.set("offset", String(nextOffset));
    window.history.replaceState({}, "", url);
  };
  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <PageTitle>顧問先</PageTitle>
        <Button
          aria-hidden={showRegistration}
          className="border border-slate-200 !px-2.5 !py-[5px] text-sm font-semibold leading-5"
          variant="primary"
          onClick={() => setShowRegistration(true)}
        >
          顧問先を追加
        </Button>
      </div>
      <SearchBox
        className="mb-6 text-sm leading-5"
        inputClassName="mt-px !h-8 !bg-transparent"
        value={query}
        onChange={(value) => {
          setQuery(value);
          setOffset(0);
          updateUrl(value, 0);
        }}
      />
      {result.loading ? (
        <StateMessage state="loading-state">読み込み中</StateMessage>
      ) : result.error ? (
        <StateMessage state="error-state">顧問先を読み込めません</StateMessage>
      ) : (
        <>
          {registrationError ? <StateMessage state="error-state">顧問先を登録できません</StateMessage> : null}
          <ClientListView
            records={result.data?.clients ?? []}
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
            onRegister={register}
            showRegistration={showRegistration}
          />
        </>
      )}
    </>
  );
}
