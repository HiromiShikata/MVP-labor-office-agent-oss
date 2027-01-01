import { useState } from "react";
import { articleExcerpt } from "../../../../../domain/law/article-excerpt";
import { Badge } from "../../../../components/ui/badge";
import { Breadcrumb } from "../../../../components/ui/breadcrumb";
import { Button } from "../../../../components/ui/button";
import { Card, ringCardClassName } from "../../../../components/ui/card";
import { Icon, type IconName } from "../../../../components/ui/icon";
import { procedureKindLabel, procedureKindShortLabel } from "../../domain/procedure-kind-label";
import type { ProcedureDetailModel, ProcedureFilingRecord } from "../../domain/types";

const premiumItemLabels = { health: "健康保険", care: "介護保険", support: "子ども・子育て支援金", pension: "厚生年金保険" } as const;
const statusLabels: Record<string, { label: string; icon: IconName; className: string }> = {
  drafted: { label: "AI が作成済み", icon: "drafted", className: "bg-[var(--color-info-background)] text-[var(--color-info)]" },
  submission_waiting: {
    label: "承認済み・送信待ち",
    icon: "submissionWaiting",
    className: "bg-[var(--color-success-background)] text-[var(--color-success)]",
  },
  collecting_info: { label: "情報待ち", icon: "collectingInformation", className: "bg-[var(--color-warning-background)] text-[var(--color-warning)]" },
};
const headingClassName = "mb-4 text-base font-semibold leading-6";
const detailCardClassName = ringCardClassName.replace("ring-slate-900/10", "ring-[#e0e4e8]");

const draftFieldLabels: Record<string, { label: string; isDate: boolean }> = {
  displayName: { label: "氏名", isDate: false },
  applicableInsurance: { label: "加入保険", isDate: false },
  lossDate: { label: "資格喪失日", isDate: true },
};

const formatYen = (value: number) => `${value.toLocaleString("ja-JP")}円`;
const formatRate = (rate: number) => `${Number((rate * 100).toFixed(2))}%`;
const formatJapaneseDate = (date: string) => {
  const [year, month, day] = date.split("-").map(Number);
  return year && month && day ? `${year}年${month}月${day}日` : date;
};

function LeaveDateForm({ initialLeaveDate, onSave }: { initialLeaveDate: string; onSave: (leaveDate: string) => void }) {
  const [leaveDate, setLeaveDate] = useState(initialLeaveDate);
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        onSave(leaveDate);
      }}
    >
      <label className="flex flex-col gap-1">
        退社日
        <input
          className="w-40 rounded border border-slate-300 px-2 py-1"
          type="date"
          value={leaveDate}
          onChange={(event) => setLeaveDate(event.target.value)}
        />
      </label>
      <Button className="self-start border border-slate-200 !px-2.5 !py-[5px] text-sm font-semibold leading-5" type="submit">
        保存
      </Button>
    </form>
  );
}

export function ProcedureDetailView({
  model,
  onApprove,
  onSaveLeaveDate,
}: {
  model: ProcedureDetailModel;
  onApprove: () => void;
  onSaveLeaveDate?: (leaveDate: string) => void;
}) {
  const { procedure, detail, draft, deadlineOn } = model;
  const status = statusLabels[procedure.status];
  const filing = detail.filing;
  const draftEntries = (filing ? [] : Object.entries(draft.fields)).filter(([key]) => key !== "leaveDate");
  return (
    <div className="pt-px">
      <Breadcrumb parent={{ label: "手続き", href: "/admin/procedures" }} current={procedureKindShortLabel(procedure.kind)} />
      <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div>
          <h1 className="mb-2 text-2xl font-semibold">{procedureKindLabel(procedure.kind)}</h1>
          {status ? (
            <Badge className={`items-center gap-1 !py-0 leading-[18px] ${status.className}`}>
              <Icon name={status.icon} className="size-3" />
              {status.label}
            </Badge>
          ) : null}
        </div>
        {procedure.status === "drafted" ? (
          <Button className="self-start border border-slate-200 !px-2.5 !py-[5px] text-sm font-semibold leading-5" onClick={onApprove}>
            承認
          </Button>
        ) : null}
      </div>
      <div className="grid gap-6 md:grid-cols-2">
        <Card className={detailCardClassName}>
          <h2 className={headingClassName}>対象従業員</h2>
          {detail.employee ? (
            <div className="flex flex-col gap-4">
              {detail.clientName ? <p>{detail.clientName}</p> : null}
              <p>
                {detail.employee.displayName}
                {detail.employee.ageYears === null ? "" : `　${detail.employee.ageYears}歳`}
              </p>
              {detail.employee.hiredOn ? <p>入社日　{formatJapaneseDate(detail.employee.hiredOn)}</p> : null}
              {detail.employee.leaveDate ? <p>退社日　{formatJapaneseDate(detail.employee.leaveDate)}</p> : null}
            </div>
          ) : (
            <p>対象従業員はありません</p>
          )}
        </Card>
        <Card className={detailCardClassName}>
          <h2 className={headingClassName}>届出データ</h2>
          {filing || draftEntries.length || draft.missingRequiredFields.length ? (
            <div className="flex flex-col gap-4">
              {filing ? <FilingLines filing={filing} /> : null}
              {procedure.kind === "social_insurance_loss" && procedure.status === "drafted" && onSaveLeaveDate ? (
                <LeaveDateForm initialLeaveDate={draft.fields.leaveDate ?? ""} onSave={onSaveLeaveDate} />
              ) : null}
              {draftEntries.map(([key, value]) => {
                const field = draftFieldLabels[key];
                return (
                  <p key={key}>
                    {field ? field.label : key}　{field?.isDate ? formatJapaneseDate(value) : value}
                  </p>
                );
              })}
              {draft.missingRequiredFields.map((field) => (
                <p className="text-amber-800" key={field}>
                  不足：<span>{field}</span>
                </p>
              ))}
            </div>
          ) : (
            <p>届出データはありません</p>
          )}
        </Card>
      </div>
      <Card className={`mt-6 ${detailCardClassName}`}>
        <h2 className={headingClassName}>保険料の計算内訳（月額・本人負担）</h2>
        {filing?.premiumBreakdown.length ? <PremiumTable items={filing.premiumBreakdown} /> : <p>保険料の計算内訳はありません</p>}
      </Card>
      <Card className={`mt-6 ${detailCardClassName}`}>
        <h2 className={headingClassName}>期限</h2>
        {deadlineOn ? (
          <div className="flex flex-col gap-4">
            <strong className="text-xl font-semibold leading-7">{formatJapaneseDate(deadlineOn)}</strong>
            {detail.deadlineRule ? <p>{detail.deadlineRule}</p> : null}
          </div>
        ) : (
          <p>期限はありません</p>
        )}
      </Card>
      {detail.basis.length ? (
        <div className="mt-6 flex flex-col gap-4">
          {detail.basis.map((basis, index) => (
            <Card className={detailCardClassName} key={basis.sourceUrl}>
              <h2 className={headingClassName}>
                [{index + 1}] {basis.title} {basis.locator}
              </h2>
              <p className="leading-[1.625]">{articleExcerpt(basis.body)}</p>
              <a className="mt-4 block break-all text-[var(--color-primary)] underline" href={basis.sourceUrl}>
                {basis.sourceUrl}
              </a>
            </Card>
          ))}
        </div>
      ) : null}
      <Card className={`mt-6 ${detailCardClassName}`}>
        <h2 className={headingClassName}>顧問先への質問と回答</h2>
        {detail.questions.length ? (
          <div className="flex flex-col gap-4">
            {detail.questions.map((item) => (
              <div className="flex flex-col gap-4" key={item.question}>
                <p>質問：{item.question}</p>
                <p>回答：{item.answer ?? "回答待ち"}</p>
              </div>
            ))}
          </div>
        ) : (
          <p>顧問先への質問はありません</p>
        )}
      </Card>
    </div>
  );
}

function FilingLines({ filing }: { filing: ProcedureFilingRecord }) {
  return (
    <>
      <p>報酬月額　{formatYen(filing.monthlyPayYen)}</p>
      <p>
        健康保険　第{filing.health.grade}級　{formatYen(filing.health.standardRemunerationYen)}
      </p>
      {filing.pension ? (
        <p>
          厚生年金保険　第{filing.pension.grade}級　{formatYen(filing.pension.standardRemunerationYen)}
        </p>
      ) : null}
    </>
  );
}

function PremiumTable({ items }: { items: ProcedureFilingRecord["premiumBreakdown"] }) {
  return (
    <table className="w-full text-left">
      <thead>
        <tr className="border-b border-slate-300">
          <th className="h-10 px-2 font-semibold">項目</th>
          <th className="h-10 px-2 font-semibold">料率（全体）</th>
          <th className="h-10 px-2 font-semibold">本人負担</th>
        </tr>
      </thead>
      <tbody>
        {items.map((item) => (
          <tr className="border-b border-slate-300" key={item.item}>
            <td className="p-2">{premiumItemLabels[item.item]}</td>
            <td className="p-2">{formatRate(item.rate)}</td>
            <td className="p-2">{formatYen(item.employeeAmountYen)}</td>
          </tr>
        ))}
        <tr>
          <td className="p-2">合計</td>
          <td className="p-2 text-slate-500">—</td>
          <td className="p-2">{formatYen(items.reduce((total, item) => total + item.employeeAmountYen, 0))}</td>
        </tr>
      </tbody>
    </table>
  );
}
