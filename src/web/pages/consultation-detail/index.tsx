import { useEffect, useState } from "react";
import { UNWRITTEN_ANSWER_BODY } from "../../../domain/consultation/unwritten-answer-body";
import { articleExcerpt } from "../../../domain/law/article-excerpt";
import { fetchJson } from "../../api/api-client";
import { fetchPrincipal } from "../../api/principal";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { Icon, reasonIconName } from "../../components/ui/icon";
import { TabsList, TabsTrigger } from "../../components/ui/tabs";
import { Textarea } from "../../components/ui/textarea";
import { can, useSession } from "../../session/permissions";
import { reasonLabel } from "../consultation-list/domain/reason-label";
import { StateMessage } from "../shared";

type Citation = { evidenceId: string; title: string; locator: string | null; sourceUrl: string; body?: string };
type Consultation = {
  id: string;
  clientId?: string;
  subject?: string;
  answerHumanWritten?: boolean;
  question?: string;
  status: string;
  createdAt?: string;
  clientName?: string;
  topic?: string;
  label?: string;
  reasons?: string[];
  answer?: { body: string; confidence?: number; citations?: Citation[] } | string;
};
type AgentRun = { id: string; task: string; decision: string; confidence: number | null; createdAt: string };
type DetailResponse = { consultation: Consultation };
type RunsResponse = { agentRuns: AgentRun[] };
export function ConsultationDetailPage() {
  const session = useSession();
  const canView = can(session, "consultation-view");
  const canApprove = can(session, "answer-approve-reply");
  const canEditAnswer = can(session, "answer-draft-edit");
  const canViewRuns = can(session, "ai-usage-record-view");
  const id = window.location.pathname.split("/").pop() ?? "";
  const clientId = new URLSearchParams(window.location.search).get("clientId");
  const [consultation, setConsultation] = useState<Consultation | null>(null);
  const [runs, setRuns] = useState<AgentRun[]>([]);
  const [runsAvailable, setRunsAvailable] = useState(true);
  const [error, setError] = useState(false);
  const [officeRole, setOfficeRole] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draftBody, setDraftBody] = useState("");
  const [saveError, setSaveError] = useState(false);
  const [actionError, setActionError] = useState(false);
  const [tab, setTab] = useState<"answer" | "runs">("answer");
  useEffect(() => {
    if (!canView) return;
    Promise.all([fetchJson<DetailResponse>(`/api/consultations/${id}?clientId=${encodeURIComponent(clientId ?? "")}`), fetchPrincipal().catch(() => null)])
      .then(async ([detail, authenticatedPrincipal]) => {
        setConsultation(detail.consultation);
        setOfficeRole(authenticatedPrincipal !== null && authenticatedPrincipal.role !== "client");
        if (canViewRuns)
          try {
            const runResponse = await fetchJson<RunsResponse>(`/api/agent-runs?consultationId=${encodeURIComponent(id)}&limit=50&offset=0`);
            setRuns(runResponse.agentRuns);
          } catch {
            setRunsAvailable(false);
          }
        else setRunsAvailable(false);
      })
      .catch(() => setError(true));
  }, [id, clientId, canView, canViewRuns]);
  const approve = () => {
    setSaveError(false);
    setActionError(false);
    fetchJson(`/api/consultations/${id}/approve?clientId=${encodeURIComponent(consultation?.clientId ?? clientId ?? "")}`, { method: "POST" })
      .then(() => fetchJson<DetailResponse>(`/api/consultations/${id}?clientId=${encodeURIComponent(consultation?.clientId ?? clientId ?? "")}`))
      .then(({ consultation: refreshedConsultation }) => setConsultation(refreshedConsultation))
      .catch(() => setActionError(true));
  };
  const startEditing = () => {
    const currentAnswer = typeof consultation?.answer === "string" ? consultation.answer : (consultation?.answer?.body ?? "");
    setDraftBody(currentAnswer === UNWRITTEN_ANSWER_BODY ? "" : currentAnswer);
    setEditing(true);
  };
  const cancelEditing = () => {
    setSaveError(false);
    setEditing(false);
  };
  const saveEditing = () => {
    setSaveError(false);
    fetchJson<{ answer: { body: string } }>(`/api/consultations/${id}/answer`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ body: draftBody }),
    })
      .then(({ answer: savedAnswer }) => {
        setConsultation((current) =>
          current
            ? {
                ...current,
                answerHumanWritten: true,
                answer: typeof current.answer === "string" ? savedAnswer.body : { ...current.answer, body: savedAnswer.body },
              }
            : current,
        );
        setEditing(false);
      })
      .catch(() => setSaveError(true));
  };
  if (error) return <StateMessage state="error-state">相談を読み込めません</StateMessage>;
  if (!consultation) return <StateMessage state="loading-state">読み込み中</StateMessage>;
  const answer = typeof consultation.answer === "string" ? consultation.answer : consultation.answer?.body;
  const citations = typeof consultation.answer === "string" ? [] : (consultation.answer?.citations ?? []);
  const confidence = typeof consultation.answer === "string" ? undefined : consultation.answer?.confidence;
  const aiDraftExists = answer !== undefined && answer !== UNWRITTEN_ANSWER_BODY && consultation.answerHumanWritten !== true;
  const displayedConfidence = aiDraftExists ? confidence : undefined;
  const automatic = consultation.status === "auto_answered" || Boolean(consultation.label);
  const summary = [consultation.clientName, displayedConfidence !== undefined ? `確信度 ${Math.round(displayedConfidence * 100)}%` : undefined]
    .filter(Boolean)
    .join(" · ");
  const answerLines = (answer ?? "")
    .split("\n")
    .filter((line) => line.trim() !== "")
    .map((line, position, lines) => ({ line, key: `${line}#${lines.slice(0, position).filter((earlier) => earlier === line).length}` }));
  return (
    <>
      <nav aria-label="パンくず" className="mb-6 flex items-center gap-1.5">
        <a className="text-[var(--color-muted-foreground)]" href="/admin/consultations">
          相談
        </a>
        <Icon name="chevronRight" className="size-3.5" />
        <span aria-current="page">{consultation.subject}</span>
      </nav>
      <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-start md:justify-between" data-testid="detail-header">
        <div>
          <h1 className="mb-2 text-2xl font-semibold">{consultation.subject ?? "相談"}</h1>
          <div className="flex flex-wrap items-center gap-2 leading-[21px]">
            <Badge
              className={
                automatic ? "bg-[var(--color-info-background)] text-[var(--color-info)]" : "bg-[var(--color-warning-background)] text-[var(--color-warning)]"
              }
            >
              <Icon name={automatic ? "automatic" : "pending"} className="size-3" />
              {consultation.status === "replied" ? "返信済み" : automatic ? "AI が自動回答済み" : "社労士の確認待ち"}
            </Badge>
            {consultation.reasons?.map((reason) => (
              <Badge className="bg-[var(--color-warning-background)] text-[var(--color-warning)]" data-testid="reason-badge" key={reason}>
                <Icon name={reasonIconName(reason)} className="size-3" />
                {reasonLabel(reason, consultation.answer ? citations.length : undefined, consultation.createdAt)}
              </Badge>
            ))}
            {summary ? <span>{summary}</span> : null}
            {consultation.clientName && displayedConfidence !== undefined ? (
              <span className="sr-only">確信度 {Math.round(displayedConfidence * 100)}%</span>
            ) : null}
          </div>
        </div>
        {canApprove && consultation.status !== "replied" && !automatic ? (
          <div className="self-start">
            <Button className="whitespace-nowrap" disabled={editing || answer === UNWRITTEN_ANSWER_BODY} onClick={approve}>
              承認して返信
            </Button>
            {answer === UNWRITTEN_ANSWER_BODY ? <div>回答を書いて保存するまで承認できません。</div> : null}
            {actionError ? <div role="alert">承認できません</div> : null}
          </div>
        ) : null}
      </div>
      <TabsList className="mb-8">
        {runsAvailable
          ? (
              [
                ["answer", "回答"],
                ["runs", "AI の実行記録"],
              ] as const
            ).map(([value, label]) => (
              <TabsTrigger aria-selected={tab === value} className="px-1.5" key={value} onClick={() => setTab(value)}>
                {label}
              </TabsTrigger>
            ))
          : null}
      </TabsList>
      {tab === "answer" ? (
        <>
          <Card className="mb-6">
            <h2 className="mb-4 text-base font-medium leading-6">質問</h2>
            <p>{consultation.question ?? ""}</p>
          </Card>
          <Card className="mb-6">
            <h2 className="mb-4 text-base font-medium leading-6">{aiDraftExists ? "AI の回答案" : "回答"}</h2>
            {editing ? (
              <div className="space-y-3">
                <Textarea
                  aria-label={aiDraftExists ? "AI の回答案" : "回答"}
                  className="min-h-40 w-full"
                  value={draftBody}
                  onChange={(event) => setDraftBody(event.target.value)}
                />
                {saveError ? <div role="alert">保存できませんでした</div> : null}
                <div className="flex gap-2">
                  <Button onClick={saveEditing}>保存</Button>
                  <Button onClick={cancelEditing} variant="outline">
                    キャンセル
                  </Button>
                </div>
              </div>
            ) : (
              <>
                {answer === UNWRITTEN_ANSWER_BODY ? <p>AI の回答案はありません。回答を書いて保存してください。</p> : null}
                {answer !== UNWRITTEN_ANSWER_BODY
                  ? answerLines.map(({ line, key }) => (
                      <p className="mb-4" key={key}>
                        {line}
                      </p>
                    ))
                  : null}
                {canEditAnswer && officeRole && consultation.status !== "replied" && answer !== undefined ? (
                  <Button onClick={startEditing} variant="outline">
                    {answer === UNWRITTEN_ANSWER_BODY ? "回答を書く" : "編集"}
                  </Button>
                ) : null}
              </>
            )}
          </Card>
          <h2 className="mb-6 text-xl font-semibold">根拠</h2>
          {citations.map((citation, index) => (
            <Card className="mb-4" key={citation.evidenceId}>
              <h3 className="mb-4 text-base font-medium leading-6">
                [{index + 1}] {citation.title} {citation.locator}
              </h3>
              {citation.body ? <p className="mb-4 leading-relaxed">{articleExcerpt(citation.body)}</p> : null}
              <a className="break-all text-[var(--color-primary)] underline" href={citation.sourceUrl}>
                {citation.sourceUrl}
              </a>
            </Card>
          ))}
        </>
      ) : (
        <Card>
          <h2 className="mb-4 font-semibold">AI の実行記録</h2>
          {runs.map((run) => (
            <div className="flex items-center gap-2" key={run.id}>
              <Badge
                className={
                  run.task === "human_edit"
                    ? "bg-[var(--color-accent)] text-[var(--color-accent-foreground)]"
                    : "bg-[var(--color-info-background)] text-[var(--color-info)]"
                }
              >
                <Icon name={run.task === "human_edit" ? "humanEdit" : "automatic"} className="size-3" />
                {run.task === "human_edit" ? "社労士による編集" : "AI の回答案"}
              </Badge>
              <span aria-hidden="true">·</span>
              <span>{run.decision === "needs_review" ? "要確認" : run.decision === "human_edit" ? "修正済み" : run.decision}</span>
            </div>
          ))}
        </Card>
      )}
    </>
  );
}
