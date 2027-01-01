import { useEffect, useState } from "react";
import { fetchJson } from "../../../../api/api-client";
import type {
  ClientAttributes,
  ClientConsultationRecord,
  ClientDetailModel,
  ClientDetailRecord,
  ClientGrantCandidateRecord,
  ClientProcedureRecord,
  ClientWorkRuleRecord,
  EmployeeRecord,
} from "../../domain/types";

const emptyWhenForbidden = <T>(request: Promise<T>, empty: T): Promise<T> =>
  request.catch((error: unknown) => {
    if (error instanceof Error && error.message.includes("403")) return empty;
    throw error;
  });

const loadClientDetail = async (id: string): Promise<ClientDetailModel> => {
  const clientId = encodeURIComponent(id);
  const [client, employees, consultations, procedures, workRules, grants] = await Promise.all([
    fetchJson<{ client: ClientDetailRecord }>(`/api/clients/${id}`),
    fetchJson<{ employees: EmployeeRecord[] }>(`/api/employees?clientId=${clientId}&limit=50&offset=0`),
    emptyWhenForbidden(fetchJson<{ consultations: ClientConsultationRecord[]; total: number }>(`/api/consultations?clientId=${clientId}&limit=100&offset=0`), {
      consultations: [],
      total: 0,
    }),
    emptyWhenForbidden(fetchJson<{ procedures: ClientProcedureRecord[]; total: number }>(`/api/procedures?clientId=${clientId}&limit=100&offset=0`), {
      procedures: [],
      total: 0,
    }),
    fetchJson<{ workRules: ClientWorkRuleRecord[]; total: number }>(`/api/clients/${id}/work-rules`),
    emptyWhenForbidden(fetchJson<{ candidates: ClientGrantCandidateRecord[] }>(`/api/grant-candidates?clientId=${clientId}`), { candidates: [] }),
  ]);
  return {
    client: client.client,
    employees: employees.employees,
    consultations: {
      records: [...consultations.consultations].sort((first, second) => second.createdAt.localeCompare(first.createdAt)),
      total: consultations.total,
    },
    procedures: {
      records: [...procedures.procedures].sort((first, second) => (first.dueOn ?? "9999").localeCompare(second.dueOn ?? "9999")),
      total: procedures.total,
    },
    workRules: { records: workRules.workRules, total: workRules.total },
    grantCandidates: grants.candidates,
  };
};

export function useClientDetail(id: string) {
  const [result, setResult] = useState<{ model?: ClientDetailModel; loading: boolean; error: boolean }>({ loading: true, error: false });
  const [saveError, setSaveError] = useState(false);
  useEffect(() => {
    let active = true;
    setResult({ loading: true, error: false });
    loadClientDetail(id)
      .then((model) => active && setResult({ model, loading: false, error: false }))
      .catch(() => active && setResult({ loading: false, error: true }));
    return () => {
      active = false;
    };
  }, [id]);
  const save = async (attributes: ClientAttributes) => {
    try {
      const response = await fetchJson<{ client: ClientDetailRecord }>(`/api/clients/${id}`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(attributes),
      });
      setSaveError(false);
      setResult((current) => (current.model ? { ...current, model: { ...current.model, client: response.client } } : current));
      return true;
    } catch {
      setSaveError(true);
      return false;
    }
  };
  return { ...result, save, saveError };
}
