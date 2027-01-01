import { useCallback, useEffect, useState } from "react";
import { fetchJson } from "../../../../api/api-client";
import type { ProcedureDetail, ProcedureDetailModel, ProcedureDetailRecord, ProcedureDraftFields } from "../../domain/types";

type ProcedureResponse = {
  procedureCase: ProcedureDetailRecord;
  deadline: { dueOn: string } | null;
  draft: { payloadJson: string; validationJson: string } | null;
  detail: ProcedureDetail;
};

const parseJsonObject = (source: string | undefined): Record<string, unknown> => {
  if (!source) return {};
  try {
    const value: unknown = JSON.parse(source);
    return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  } catch (error) {
    console.error("invalid procedure draft JSON", error);
    return {};
  }
};

const parseProcedureDraft = (draft: ProcedureResponse["draft"]): ProcedureDraftFields => {
  const fields = Object.fromEntries(
    Object.entries(parseJsonObject(draft?.payloadJson)).filter((entry): entry is [string, string] => typeof entry[1] === "string"),
  );
  const validation = parseJsonObject(draft?.validationJson);
  const missing = validation.missingRequiredFields ?? validation.errors;
  return { fields, missingRequiredFields: Array.isArray(missing) ? missing.filter((field): field is string => typeof field === "string") : [] };
};

export function useProcedureDetail(id: string, clientId: string | null) {
  const [model, setModel] = useState<ProcedureDetailModel | null>(null);
  const [error, setError] = useState(false);
  const [approvalError, setApprovalError] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const loadDetail = useCallback(
    (active: () => boolean) => {
      fetchJson<ProcedureResponse>(`/api/procedures/${id}${clientId ? `?clientId=${encodeURIComponent(clientId)}` : ""}`)
        .then((response) => {
          if (!active()) return;
          setModel({
            procedure: response.procedureCase,
            detail: response.detail,
            draft: parseProcedureDraft(response.draft),
            deadlineOn: response.deadline?.dueOn ?? null,
          });
        })
        .catch(() => active() && setError(true));
    },
    [id, clientId],
  );
  useEffect(() => {
    let active = true;
    loadDetail(() => active);
    return () => {
      active = false;
    };
  }, [loadDetail]);
  const saveLeaveDate = async (leaveDate: string) => {
    if (!model) return;
    try {
      await fetchJson(`/api/procedures/${id}/draft`, {
        method: "PUT",
        headers: { "content-type": "application/json", "X-Client-Id": model.procedure.clientId },
        body: JSON.stringify({
          displayName: model.draft.fields.displayName,
          applicableInsurance: model.draft.fields.applicableInsurance,
          leaveDate,
        }),
      });
      setSaveError(false);
      loadDetail(() => true);
    } catch {
      setSaveError(true);
    }
  };
  const approve = async () => {
    if (!model) return;
    try {
      await fetchJson("/api/procedures/bulk-approve", {
        method: "POST",
        headers: { "content-type": "application/json", "X-Client-Id": model.procedure.clientId },
        body: JSON.stringify({ procedureCaseIds: [model.procedure.id] }),
      });
      setApprovalError(false);
      setModel((current) => current && { ...current, procedure: { ...current.procedure, status: "submission_waiting" } });
    } catch {
      setApprovalError(true);
    }
  };
  return { model, error, approvalError, approve, saveError, saveLeaveDate };
}
