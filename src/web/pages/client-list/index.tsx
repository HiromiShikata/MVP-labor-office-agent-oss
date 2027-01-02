import { useState } from "react";
import { fetchJson } from "../../api/api-client";
import { useCsvImport } from "../../api/use-csv-import";
import { Button } from "../../components/ui/button";
import { can, useSession } from "../../session/permissions";
import { CsvImportDialogView, PageTitle, SearchBox, StateMessage } from "../shared";
import { ClientListView } from "./adapter/presentation/ClientListView";
import { useClientList } from "./adapter/repository/useClientList";
import type { ClientRecord } from "./domain/types";

const clientImportErrorLabel = (code: string) =>
  ({
    column_count_mismatch: "項目数が見出しと合いません",
    field_required: "必須項目がありません",
    field_too_long: "項目が長すぎます",
    duplicate_name_in_file: "同じ顧問先名がファイル内にあります",
    duplicate_client_name: "同じ顧問先名がすでに登録されています",
  })[code] ?? "内容を確認してください";
export function ClientListPage() {
  const session = useSession();
  const canRegister = can(session, "client-and-employee-register", "tenant");
  const canUpload = can(session, "client-and-employee-register", "tenant");
  const parameters = window.location.pathname === "/admin/clients" ? new URLSearchParams(window.location.search) : new URLSearchParams();
  const [query, setQuery] = useState(parameters.get("q") ?? "");
  const [offset, setOffset] = useState(Number(parameters.get("offset") ?? 0));
  const [refresh, setRefresh] = useState(0);
  const [registrationError, setRegistrationError] = useState(false);
  const [showRegistration, setShowRegistration] = useState(false);
  const limit = 50;
  const result = useClientList(query, limit, offset, refresh);
  const upload = useCsvImport("/api/clients/import", () => setRefresh((value) => value + 1));
  const [uploadOpen, setUploadOpen] = useState(false);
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
      <div className="flex flex-wrap items-start justify-between gap-3">
        <PageTitle>顧問先</PageTitle>
        {canRegister ? (
          <Button
            aria-hidden={showRegistration}
            className="border border-slate-200 !px-2.5 !py-[5px] text-sm font-semibold leading-5"
            variant="primary"
            onClick={() => setShowRegistration(true)}
          >
            顧問先を追加
          </Button>
        ) : null}
        {canUpload ? (
          <Button variant="outline" onClick={() => setUploadOpen(true)}>
            顧問先情報のアップロード
          </Button>
        ) : null}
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
      {canUpload && uploadOpen ? (
        <CsvImportDialogView
          title="顧問先のアップロード"
          rows={upload.rows}
          committed={upload.committed}
          errorMessage={upload.errorMessage}
          errorLabel={clientImportErrorLabel}
          onFileChange={upload.chooseFile}
          onConfirm={upload.confirm}
          onClose={() => {
            upload.close();
            setUploadOpen(false);
          }}
        />
      ) : null}
    </>
  );
}
