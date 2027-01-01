import { Button } from "../../../../components/ui/button";
import { Card } from "../../../../components/ui/card";
import { Input } from "../../../../components/ui/input";
import { Select } from "../../../../components/ui/select";
import { PortalDetailHeaderView } from "../../../portal-detail-header/adapter/presentation/PortalDetailHeaderView";
import { PortalStatusBadgeView } from "../../../portal-status/adapter/presentation/PortalStatusBadgeView";
import { portalProcedureDetailKindLabel, portalProcedureStatus } from "../../../portal-status/portal-status-labels";
import type { PortalProcedureDetail, PortalProcedureInformation } from "../../domain/types";

const cardClassName = "rounded-xl! border-0! shadow-none! ring-1 ring-[#e0e4e8]";
const fieldClassName = "mt-2 block h-8 w-full border-slate-300 bg-white py-0! px-2.5!";

const formatDate = (value: string) => {
  const [year, month, day] = value.split("-").map(Number);
  return year && month && day ? `${year}年${month}月${day}日` : value;
};

const formatInformation = ({ format }: PortalProcedureInformation, value: string) => {
  if (format === "date") return formatDate(value);
  if (format === "yen") return `${Number(value).toLocaleString("ja-JP")}円`;
  return value;
};

function InformationIcon({ filled }: { filled: boolean }) {
  return (
    <svg
      aria-hidden="true"
      className={`size-4 shrink-0 ${filled ? "text-[var(--color-status-done)]" : "text-[var(--color-status-pending)]"}`}
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2"
      viewBox="0 0 24 24"
    >
      <path d={filled ? "M21.8 10A10 10 0 1 1 17 3.3 M9 11l3 3L22 4" : "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z M12 8v4 M12 16h.01"} />
    </svg>
  );
}

function MissingField({ item }: { item: PortalProcedureInformation }) {
  const id = `information-${item.fieldKey}`;
  return (
    <div>
      <label className="flex items-center gap-2 leading-5" htmlFor={id}>
        <InformationIcon filled={false} />
        {item.label}
      </label>
      {item.options.length > 0 ? (
        <span className="relative block">
          <Select id={id} name={item.fieldKey} defaultValue="" className={`${fieldClassName} appearance-none invalid:text-slate-600`} required>
            <option value="" disabled>
              選択してください
            </option>
            {item.options.map((option) => (
              <option className="text-[var(--color-foreground)]" key={option}>
                {option}
              </option>
            ))}
          </Select>
          <svg
            aria-hidden="true"
            className="pointer-events-none absolute top-2 right-2.5 size-4 text-slate-600"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
          >
            <path d="m6 9 6 6 6-6" />
          </svg>
        </span>
      ) : (
        <Input
          id={id}
          name={item.fieldKey}
          type={item.format === "date" ? "date" : "text"}
          inputMode={item.format === "yen" ? "numeric" : undefined}
          className={fieldClassName}
        />
      )}
    </div>
  );
}

export function PortalProcedureDetailView({
  procedure,
  onAnswer,
  errorMessage,
}: {
  procedure: PortalProcedureDetail;
  onAnswer: (answers: Record<string, string>) => void;
  errorMessage: string | null;
}) {
  const status = portalProcedureStatus(procedure.status);
  const kindLabel = portalProcedureDetailKindLabel(procedure.kind);
  const filled = procedure.information.filter((item) => item.value !== null);
  const missing = procedure.information.filter((item) => item.value === null);
  return (
    <div className="pt-px leading-5">
      <PortalDetailHeaderView
        collectionLabel="手続き"
        collectionPath="/portal/procedures"
        title={kindLabel}
        badge={<PortalStatusBadgeView tone={status.tone} label={status.label} />}
      />
      <Card className={`mb-6 ${cardClassName}`}>
        <h2 className="mb-4 text-base font-semibold">進み具合</h2>
        {procedure.information.length > 0 ? (
          <div
            aria-label="進み具合"
            aria-valuemax={procedure.information.length}
            aria-valuemin={0}
            aria-valuenow={filled.length}
            className="mb-4 block h-1 w-full overflow-hidden rounded-full bg-[#eef2f5]"
            role="progressbar"
          >
            <div className="h-full rounded-full bg-[var(--color-primary)]" style={{ width: `${(filled.length / procedure.information.length) * 100}%` }} />
          </div>
        ) : null}
        <div className="space-y-4">
          <p>{[procedure.clientName, procedure.employeeName].filter(Boolean).join("　・　")}</p>
          {procedure.eventDate ? (
            <p>
              {procedure.kind === "social_insurance_loss" ? "退社日" : "入社日"}：{formatDate(procedure.eventDate)}
            </p>
          ) : null}
          {procedure.deadlineRule ? <p>期限：{procedure.deadlineRule}</p> : null}
        </div>
      </Card>
      {procedure.information.length > 0 ? (
        <Card className={cardClassName}>
          <h2 className="mb-4 text-base font-semibold">届出に必要な情報</h2>
          {filled.length > 0 ? (
            <section>
              <h3 className="mb-4 font-semibold">入力済み</h3>
              <dl>
                {filled.map((item) => (
                  <div className="flex justify-between gap-4 border-b border-slate-300 py-2 last:border-b-0" key={item.fieldKey}>
                    <dt className="flex items-start gap-2">
                      <InformationIcon filled />
                      {item.label}
                    </dt>
                    <dd className="text-right">{formatInformation(item, item.value ?? "")}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ) : null}
          {missing.length > 0 ? (
            <form
              noValidate
              onSubmit={(event) => {
                event.preventDefault();
                const entries = [...new FormData(event.currentTarget).entries()];
                onAnswer(Object.fromEntries(entries.map(([key, value]) => [key, value.toString().trim()]).filter(([, value]) => value !== "")));
              }}
            >
              <h3 className="mt-4 mb-4 font-semibold">不足</h3>
              <div className="space-y-4">
                {missing.map((item) => (
                  <MissingField item={item} key={item.fieldKey} />
                ))}
              </div>
              {errorMessage ? (
                <p className="mt-2 text-red-700" role="alert">
                  {errorMessage}
                </p>
              ) : null}
              <Button className="mt-4 h-8 border border-slate-300 px-2.5! py-0! text-sm font-semibold" type="submit">
                回答する
              </Button>
            </form>
          ) : null}
        </Card>
      ) : null}
    </div>
  );
}
