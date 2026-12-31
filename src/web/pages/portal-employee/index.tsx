import { useState } from "react";
import { isCalendarDate } from "../../../domain/procedure/is-calendar-date";
import { Button } from "../../components/ui/button";
import { PortalConsentFieldView } from "../portal-consent/adapter/presentation/PortalConsentFieldView";
import { isConsentRequired, usePortalConsent } from "../portal-consent/adapter/repository/usePortalConsent";
import { StateMessage } from "../shared";
import { PortalEmployeeForm, PortalEmployeeRetirementForm, PortalEmployeeView } from "./adapter/presentation/PortalEmployeeView";
import { usePortalEmployees } from "./adapter/repository/usePortalEmployees";
import type { PortalEmployeeRegistration, PortalEmployeeRetirement } from "./domain/types";

type EmployeeEventError = Error & { code?: string; prefecture?: string };

async function postEmployeeEvent(path: string, init: RequestInit) {
  const response = await globalThis.fetch(path, init);
  if (response.ok) return;
  const body = (await response.json()) as { error?: string; prefecture?: string };
  const error = new Error(`Request failed: ${response.status}`) as EmployeeEventError;
  error.code = body.error;
  error.prefecture = body.prefecture;
  throw error;
}

export function PortalEmployeePage() {
  const [offset, setOffset] = useState(0);
  const [refresh, setRefresh] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [openForm, setOpenForm] = useState<"join" | "leave" | null>(null);
  const consent = usePortalConsent();
  const result = usePortalEmployees(offset, refresh);
  const records = result.data?.employees ?? [];

  const open = (form: "join" | "leave") => {
    setOpenForm(form);
    setErrorMessage(null);
    setNotice(null);
  };
  const post = async (consented: boolean, event: Record<string, unknown>, failureMessage: string, successMessage: string) => {
    if (consent.notice && !consented) return setErrorMessage("利用目的を確認してから送信してください");
    try {
      const clientId = result.clientId;
      if (!clientId) throw new Error("Client identity is unavailable");
      if (consent.notice) await consent.recordConsent(clientId);
      await postEmployeeEvent("/api/employee-events", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ clientId, ...event }),
      });
      setErrorMessage(null);
      setOpenForm(null);
      setNotice(successMessage);
      setRefresh((value) => value + 1);
    } catch (submissionError) {
      if ((submissionError as EmployeeEventError).code === "unsupported_prefecture")
        return setErrorMessage(
          `顧問先の都道府県（${(submissionError as EmployeeEventError).prefecture}）の健康保険料率が登録されていないため、保険料を計算できません`,
        );
      if (!isConsentRequired(submissionError)) return setErrorMessage(failureMessage);
      await consent.requestConsent();
      setErrorMessage("利用目的を確認してから送信してください");
    }
  };
  const register = (registration: PortalEmployeeRegistration, consented: boolean) => {
    const { displayName, hiredOn, monthlyPayYen, ...rest } = registration;
    if (displayName === "") return setErrorMessage("氏名を入力してください");
    if (hiredOn !== "" && !isCalendarDate(hiredOn)) return setErrorMessage("入社日は YYYY-MM-DD の形式で入力してください");
    if (monthlyPayYen !== "" && !/^\d+$/.test(monthlyPayYen)) return setErrorMessage("報酬月額は数字で入力してください");
    const employee = {
      displayName,
      hiredOn,
      ...Object.fromEntries(Object.entries(rest).filter(([, value]) => value !== "")),
      ...(monthlyPayYen === "" ? {} : { monthlyPayYen: Number(monthlyPayYen) }),
    };
    void post(consented, { kind: "join", employee }, "従業員を登録できません", "入社を登録しました");
  };
  const retire = (retirement: PortalEmployeeRetirement, consented: boolean) => {
    const employee = records.find((record) => record.id === retirement.employeeId);
    if (!employee || retirement.leaveDate === "") return setErrorMessage("従業員と退社日を入力してください");
    void post(
      consented,
      {
        kind: "leave",
        employeeId: employee.id,
        leaveDate: retirement.leaveDate,
        employee: { displayName: employee.displayName, applicableInsurance: retirement.applicableInsurance },
      },
      "退社を登録できません",
      "退社を登録しました",
    );
  };
  const consentField = <PortalConsentFieldView notice={consent.notice} />;
  return (
    <>
      <div className="mb-6">
        <div className="flex items-start justify-between">
          <h1 className="text-2xl font-semibold">従業員</h1>
          {openForm === null ? (
            <Button className="h-8 border border-slate-300 px-2.5! py-0! text-sm font-semibold" onClick={() => open("join")}>
              入社を登録
            </Button>
          ) : null}
        </div>
        {openForm === null ? (
          <Button variant="outline" className="mt-2 h-8 bg-transparent! px-2.5! py-0! font-semibold" onClick={() => open("leave")}>
            退社を登録
          </Button>
        ) : null}
      </div>
      {openForm === "join" ? (
        <PortalEmployeeForm onSubmit={register} onCancel={() => setOpenForm(null)} consentField={consentField} disabled={!result.clientId && !result.error} />
      ) : null}
      {openForm === "leave" ? (
        <PortalEmployeeRetirementForm
          employees={records}
          onSubmit={retire}
          onCancel={() => setOpenForm(null)}
          consentField={consentField}
          disabled={!result.clientId && !result.error}
        />
      ) : null}
      {errorMessage ? <StateMessage state="error-state">{errorMessage}</StateMessage> : null}
      {notice ? (
        <p className="mb-4 text-[var(--color-status-done)]" role="status">
          {notice}
        </p>
      ) : null}
      {result.loading ? (
        <StateMessage state="loading-state">読み込み中</StateMessage>
      ) : result.error ? (
        <StateMessage state="error-state">従業員を読み込めません</StateMessage>
      ) : (
        <PortalEmployeeView records={records} offset={offset} total={result.data?.total ?? 0} onOffsetChange={setOffset} />
      )}
    </>
  );
}
