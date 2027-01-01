import { useState } from "react";
import { Breadcrumb } from "../../../../components/ui/breadcrumb";
import { Button } from "../../../../components/ui/button";
import { Card, ringCardClassName } from "../../../../components/ui/card";
import { Input } from "../../../../components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "../../../../components/ui/tabs";
import { procedureKindLabel } from "../../../procedure-detail/domain/procedure-kind-label";
import { CLIENT_DETAIL_TABS, type ClientAttributes, type ClientDetailModel, type ClientDetailTab } from "../../domain/types";

type ClientDetailViewProperties = {
  model: ClientDetailModel;
  tab: ClientDetailTab;
  onTabChange: (tab: ClientDetailTab) => void;
  onSave: (attributes: ClientAttributes) => Promise<boolean>;
};

const headingClassName = "mb-4 text-base font-semibold leading-6";
const attributeLabels = [
  ["name", "顧問先名"],
  ["prefecture", "都道府県"],
  ["municipality", "市区町村"],
  ["industry", "業種"],
  ["employeeBand", "従業員規模"],
] as const;

const formatListDate = (value: string) => {
  const date = new Date(value);
  const pad = (part: number) => String(part).padStart(2, "0");
  return Number.isNaN(date.getTime()) ? value : `${date.getFullYear()}/${pad(date.getMonth() + 1)}/${pad(date.getDate())}`;
};

export function ClientDetailView({ model, tab, onTabChange, onSave }: ClientDetailViewProperties) {
  const [editing, setEditing] = useState(false);
  const { client } = model;
  return (
    <>
      <Breadcrumb parent={{ label: "顧問先", href: "/admin/clients" }} current={client.name} />
      <div className="mb-6 flex items-start justify-between gap-3">
        <h1 className="text-2xl font-semibold">{client.name}</h1>
        <Button className="shrink-0 border border-slate-200 !px-2.5 !py-[5px] text-sm font-semibold leading-5" onClick={() => setEditing(true)}>
          編集
        </Button>
      </div>
      {editing ? (
        <ClientEditForm
          client={client}
          onCancel={() => setEditing(false)}
          onSubmit={async (attributes) => {
            if (await onSave(attributes)) setEditing(false);
          }}
        />
      ) : null}
      <Tabs className="mb-2 max-w-full overflow-x-auto">
        <TabsList aria-label="顧問先の情報">
          {CLIENT_DETAIL_TABS.map(([value, label]) => (
            <TabsTrigger
              role="tab"
              type="button"
              key={value}
              aria-selected={tab === value}
              className="whitespace-nowrap rounded-md border border-slate-300 !px-1.5 !py-0.5 text-sm leading-5 text-slate-500 aria-selected:bg-white aria-selected:font-semibold aria-selected:text-[var(--color-foreground)] aria-selected:shadow"
              onClick={() => onTabChange(value)}
            >
              {label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      <ClientDetailTabPanel model={model} tab={tab} />
    </>
  );
}

function ClientDetailTabPanel({ model, tab }: { model: ClientDetailModel; tab: ClientDetailTab }) {
  const { client, employees, consultations, procedures, workRules, grantCandidates } = model;
  const clientQuery = `?clientId=${encodeURIComponent(client.id)}`;
  const consultationRows = (records: typeof consultations.records) =>
    records.map((record) => ({
      id: record.id,
      name: record.subject,
      href: `/admin/consultations/${record.id}${clientQuery}`,
      value: formatListDate(record.createdAt),
    }));
  const procedureRows = (records: typeof procedures.records) =>
    records.map((record) => ({
      id: record.id,
      name: procedureKindLabel(record.kind),
      href: `/admin/procedures/${record.id}${clientQuery}`,
      value: record.dueOn?.replaceAll("-", "/") ?? "",
    }));
  if (tab === "employees")
    return (
      <LinkedTableCard
        title="従業員"
        columns={["氏名", "入社日"]}
        emptyMessage="従業員はありません"
        rows={employees.map((employee) => ({ id: employee.id, name: employee.displayName, value: employee.hiredOn?.replaceAll("-", "/") ?? "" }))}
      />
    );
  if (tab === "consultations")
    return <LinkedTableCard title="相談" columns={["件名", "受付日"]} emptyMessage="相談はありません" rows={consultationRows(consultations.records)} />;
  if (tab === "procedures")
    return <LinkedTableCard title="手続き" columns={["手続き", "期限"]} emptyMessage="手続きはありません" rows={procedureRows(procedures.records)} />;
  if (tab === "work-rules")
    return (
      <LinkedTableCard
        title="就業規則"
        columns={["資料名", "施行日"]}
        emptyMessage="就業規則はありません"
        rows={workRules.records.map((rule) => ({
          id: rule.id,
          name: `${rule.sourceName}（${rule.version}）`,
          value: rule.effectiveOn.replaceAll("-", "/"),
        }))}
      />
    );
  if (tab === "grants")
    return (
      <LinkedTableCard
        title="助成金候補"
        columns={["助成金", "未確認の要件（件）"]}
        emptyMessage="助成金候補はありません"
        rows={grantCandidates.map((candidate) => ({
          id: candidate.id,
          name: candidate.courseName,
          href: `/admin/subsidies${clientQuery}`,
          value: String(candidate.unconfirmedRequirementCount),
        }))}
      />
    );
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <Card className={ringCardClassName}>
        <h2 className={headingClassName}>基本情報</h2>
        <div className="flex flex-col gap-4">
          <p>
            {"所在地　"}
            <span>
              {client.prefecture}
              {client.municipality}
            </span>
          </p>
          <p>
            業種　<span>{client.industry}</span>
          </p>
          <p>
            従業員　<span>{client.employeeBand}</span>
          </p>
        </div>
      </Card>
      <Card className={ringCardClassName}>
        <h2 className={headingClassName}>関連情報</h2>
        <div className="flex flex-col gap-4">
          <p>相談　{consultations.total} 件</p>
          <p>手続き　{procedures.total} 件</p>
          <p>就業規則　{workRules.total} 件</p>
        </div>
      </Card>
      <LinkedTableCard
        title="直近の相談"
        columns={["件名", "受付日"]}
        emptyMessage="相談はありません"
        rows={consultationRows(consultations.records.slice(0, 3))}
      />
      <LinkedTableCard
        title="期限の近い手続き"
        columns={["手続き", "期限"]}
        emptyMessage="手続きはありません"
        rows={procedureRows(procedures.records.filter((record) => record.dueOn).slice(0, 3))}
      />
    </div>
  );
}

function LinkedTableCard({
  title,
  columns,
  rows,
  emptyMessage,
}: {
  title: string;
  columns: [string, string];
  rows: Array<{ id: string; name: string; value: string; href?: string }>;
  emptyMessage: string;
}) {
  return (
    <Card className={ringCardClassName}>
      <h2 className={headingClassName}>{title}</h2>
      {rows.length ? (
        <table className="w-full text-left">
          <thead>
            <tr className="border-b border-slate-300">
              <th className="h-10 px-2 font-medium">{columns[0]}</th>
              <th className="h-10 px-2 font-medium">{columns[1]}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr className="border-b border-slate-300 last:border-0" key={row.id}>
                <td className="p-2">
                  {row.href ? (
                    <a className="underline" href={row.href}>
                      {row.name}
                    </a>
                  ) : (
                    row.name
                  )}
                </td>
                <td className="p-2">{row.value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p data-testid="empty-state">{emptyMessage}</p>
      )}
    </Card>
  );
}

function ClientEditForm({
  client,
  onSubmit,
  onCancel,
}: {
  client: ClientDetailModel["client"];
  onSubmit: (attributes: ClientAttributes) => void;
  onCancel: () => void;
}) {
  const [attributes, setAttributes] = useState<ClientAttributes>({
    name: client.name,
    prefecture: client.prefecture,
    municipality: client.municipality,
    industry: client.industry,
    employeeBand: client.employeeBand,
  });
  return (
    <Card className={`mb-6 ${ringCardClassName}`}>
      <form
        className="grid gap-4 md:grid-cols-2"
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit(attributes);
        }}
      >
        {attributeLabels.map(([key, label]) => (
          <div className="flex flex-col gap-1" key={key}>
            <label htmlFor={`client-edit-${key}`}>{label}</label>
            <Input
              id={`client-edit-${key}`}
              required
              value={attributes[key]}
              onChange={(event) => setAttributes({ ...attributes, [key]: event.target.value })}
            />
          </div>
        ))}
        <div className="flex gap-2 md:col-span-2">
          <Button type="submit">保存</Button>
          <Button type="button" variant="outline" onClick={onCancel}>
            キャンセル
          </Button>
        </div>
      </form>
    </Card>
  );
}
