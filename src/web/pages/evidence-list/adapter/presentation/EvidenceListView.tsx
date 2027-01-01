import { articleExcerpt } from "../../../../../domain/law/article-excerpt";
import { Card, ringCardClassName } from "../../../../components/ui/card";
import { Pagination, StateMessage } from "../../../shared";
import type { EvidenceRecord } from "../../domain/types";

const PAGE_SIZE = 50;

export function EvidenceListView({
  records,
  selected,
  onSelect,
  offset,
  total,
  onOffsetChange,
}: {
  records: EvidenceRecord[];
  selected?: EvidenceRecord;
  onSelect: (id: string) => void;
  offset: number;
  total: number;
  onOffsetChange: (offset: number) => void;
}) {
  const laws = records.filter((record) => record.kind !== "guidance");
  const guidance = records.filter((record) => record.kind === "guidance");
  return (
    <>
      <div className="flex flex-col gap-4">
        {records.length === 0 ? <StateMessage state="empty-state">根拠資料はありません</StateMessage> : null}
        {laws.map((record, index) => (
          <Card className={ringCardClassName} key={record.id}>
            <h2 className="mb-4 text-base font-semibold leading-6">
              <button data-testid="row" type="button" className="text-left" onClick={() => onSelect(record.id)}>
                [{offset + index + 1}] <span>{record.title}</span> <span>{record.locator}</span>
              </button>
            </h2>
            <p className="leading-[1.625]">{record.excerpt ?? articleExcerpt(record.body ?? "")}</p>
            <a className="mt-4 block break-all text-[var(--color-primary)] underline" href={record.sourceUrl}>
              {record.sourceUrl}
            </a>
          </Card>
        ))}
      </div>
      {selected ? (
        <Card className={`mt-4 ${ringCardClassName}`}>
          <h2 className="text-lg font-semibold">
            {selected.title} {selected.locator}
          </h2>
          <p className="my-4 whitespace-pre-wrap">{selected.body}</p>
          <a className="break-all text-[var(--color-primary)] underline" href={selected.sourceUrl}>
            {selected.sourceUrl}
          </a>
        </Card>
      ) : null}
      {guidance.length ? (
        <ul className="mt-6 flex flex-col gap-2 text-sm">
          {guidance.map((record) => (
            <li key={record.id}>
              <a className="text-[var(--color-primary)] underline" href={record.sourceUrl}>
                {record.title}
              </a>
            </li>
          ))}
        </ul>
      ) : null}
      <Pagination offset={offset} limit={PAGE_SIZE} total={total} onChange={onOffsetChange} />
    </>
  );
}
