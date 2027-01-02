import { Badge } from "../../../../components/ui/badge";
import { Button } from "../../../../components/ui/button";
import { Icon } from "../../../../components/ui/icon";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../../../../components/ui/table";
import { Pagination } from "../../../shared";
import type { ProcedureListRecord } from "../../domain/types";

const kindLabels: Record<string, string> = {
  social_insurance_acquisition: "健康保険・厚生年金 資格取得届",
  social_insurance_loss: "健康保険・厚生年金 資格喪失届",
  employment_insurance_acquisition: "雇用保険 資格取得届",
};

function FilterSelect({ label, value, onChange, options }: { label: string; value: string; onChange: (value: string) => void; options: [string, string][] }) {
  return (
    <label className="flex min-w-0 flex-col">
      {label}
      <span className="relative mt-px inline-flex">
        <select
          aria-label={label}
          className="h-8 min-w-[82px] max-w-full appearance-none rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] pl-2.5 pr-7 [field-sizing:content] text-sm text-[var(--color-foreground)]"
          value={value}
          onChange={(event) => onChange(event.target.value)}
        >
          <option value="">すべて</option>
          {options.map(([optionValue, optionLabel]) => (
            <option key={optionValue} value={optionValue}>
              {optionLabel}
            </option>
          ))}
        </select>
        <Icon name="chevronDown" className="pointer-events-none absolute right-2.5 top-2 size-4 text-[var(--color-muted-foreground)]" />
      </span>
    </label>
  );
}

export function ProcedureListView({
  records,
  loaded,
  selectedIds,
  onToggle,
  onApprove,
  canApprove = true,
  kind,
  status,
  dueWithin,
  onFilterChange,
  offset,
  limit,
  total,
  onOffsetChange,
}: {
  records: ProcedureListRecord[];
  loaded: boolean;
  selectedIds: string[];
  onToggle: (id: string) => void;
  onApprove: () => void;
  canApprove?: boolean;
  kind: string;
  status: string;
  dueWithin: string;
  onFilterChange: (field: string, value: string) => void;
  offset: number;
  limit: number;
  total: number;
  onOffsetChange: (offset: number) => void;
}) {
  return (
    <>
      <div className="mb-8 flex flex-wrap gap-4">
        <FilterSelect label="種別" value={kind} onChange={(value) => onFilterChange("kind", value)} options={Object.entries(kindLabels)} />
        <FilterSelect
          label="状態"
          value={status}
          onChange={(value) => onFilterChange("status", value)}
          options={[
            ["drafted", "AI が作成済み"],
            ["collecting_info", "情報待ち"],
            ["submission_waiting", "承認済み・送信待ち"],
          ]}
        />
        <FilterSelect
          label="期限"
          value={dueWithin}
          onChange={(value) => onFilterChange("dueWithin", value)}
          options={[
            ["7", "7日以内"],
            ["overdue", "期限超過"],
          ]}
        />
      </div>
      <div className="mb-6 flex items-center gap-4 rounded-lg bg-[var(--color-secondary)] p-4">
        <span className="font-semibold">{selectedIds.length} 件選択中</span>
        {canApprove ? (
          <Button disabled={selectedIds.length === 0} onClick={onApprove}>
            一括承認
          </Button>
        ) : null}
      </div>
      {!loaded ? null : (
        <>
          <div className="overflow-hidden rounded-lg border border-[var(--color-border)] bg-[var(--color-card)]">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[46px] whitespace-nowrap md:w-[61px]">選択</TableHead>
                  <TableHead className="md:w-[297px]">手続き</TableHead>
                  <TableHead className="hidden md:table-cell md:w-[274px]">顧問先 / 対象者</TableHead>
                  <TableHead className="w-[94px] md:w-[123px]">期限</TableHead>
                  <TableHead className="hidden md:table-cell">状態</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {records.length === 0 ? (
                  <TableRow>
                    <TableCell data-testid="empty-state" colSpan={5} className="py-10 text-center">
                      手続きはありません
                    </TableCell>
                  </TableRow>
                ) : null}
                {records.map((record) => (
                  <TableRow data-testid="row" key={record.id}>
                    <TableCell className="h-[53px] md:h-[57px]">
                      <input
                        aria-label={`${kindLabels[record.kind] ?? record.kind}を選択`}
                        checked={selectedIds.includes(record.id)}
                        className="selection-checkbox"
                        type="checkbox"
                        onChange={() => onToggle(record.id)}
                      />
                    </TableCell>
                    <TableCell>
                      <a className="underline" href={`/admin/procedures/${record.id}?clientId=${encodeURIComponent(record.clientId)}`}>
                        {kindLabels[record.kind] ?? record.kind}
                        {!(record.kind in kindLabels) && record.employeeName ? <span className="sr-only">{record.employeeName}</span> : null}
                      </a>
                      <div className="md:hidden">
                        <ProcedureStatusBadge status={record.status} />
                        <div className="mt-1 text-sm">{record.clientName ?? ""}</div>
                        {record.employeeName ? (
                          <div className="text-sm">
                            <EmployeeName value={record.employeeName} />
                          </div>
                        ) : null}
                      </div>
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      <div className="leading-5">{record.clientName ?? ""}</div>
                      <div className="leading-5">
                        <EmployeeName value={record.employeeName ?? ""} />
                      </div>
                    </TableCell>
                    <TableCell>{record.dueOn ? record.dueOn.replaceAll("-", "/") : ""}</TableCell>
                    <TableCell className="hidden md:table-cell">
                      <ProcedureStatusBadge status={record.status} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <Pagination offset={offset} limit={limit} total={total} onChange={onOffsetChange} />
        </>
      )}
    </>
  );
}

function ProcedureStatusBadge({ status }: { status: string }) {
  if (status === "submission_waiting")
    return (
      <Badge className="bg-[var(--color-success-background)] text-[var(--color-success)]">
        <Icon name="submissionWaiting" className="size-3" />
        承認済み・送信待ち
      </Badge>
    );
  if (status === "drafted")
    return (
      <Badge className="bg-[var(--color-info-background)] text-[var(--color-info)]">
        <Icon name="drafted" className="size-3" />
        AI が作成済み
      </Badge>
    );
  return (
    <Badge className="bg-[var(--color-warning-background)] text-[var(--color-warning)]">
      <Icon name="collectingInformation" className="size-3" />
      情報待ち
    </Badge>
  );
}

function EmployeeName({ value }: { value: string }) {
  const parts = value.split(" ");
  if (parts.length === 1) return value;
  return (
    <span className="inline-flex gap-1">
      {parts.map((part) => (
        <span key={part}>{part}</span>
      ))}
    </span>
  );
}
