import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../../../../components/ui/table";
import { PortalStatusBadgeView } from "../../../portal-status/adapter/presentation/PortalStatusBadgeView";
import { portalProcedureKindLabel, portalProcedureStatus } from "../../../portal-status/portal-status-labels";
import { Pagination, SearchBox, StateMessage } from "../../../shared";
import type { PortalProcedureRecord } from "../../domain/types";

export function PortalProcedureView({
  records,
  query,
  onQueryChange,
  offset,
  total,
  onOffsetChange,
}: {
  records: PortalProcedureRecord[];
  query: string;
  onQueryChange: (value: string) => void;
  offset: number;
  total: number;
  onOffsetChange: (value: number) => void;
}) {
  return (
    <>
      <SearchBox value={query} onChange={onQueryChange} />
      {records.length === 0 ? (
        <StateMessage state="empty-state">手続きはありません</StateMessage>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-300 bg-white">
          <Table className="leading-5">
            <TableHeader>
              <TableRow className="border-b border-slate-300">
                <TableHead className="py-2.5!">手続き</TableHead>
                <TableHead className="py-2.5!">対象者</TableHead>
                <TableHead className="py-2.5!">状態</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {records.map((record) => {
                const status = portalProcedureStatus(record.status);
                return (
                  <TableRow data-testid="row" className="border-b border-slate-300 last:border-b-0" key={record.id}>
                    <TableCell>
                      <a className="text-[var(--color-primary)] underline" href={`/portal/procedures/${encodeURIComponent(record.id)}`}>
                        {portalProcedureKindLabel(record.kind)}
                      </a>
                    </TableCell>
                    <TableCell>{record.employeeName}</TableCell>
                    <TableCell>
                      <PortalStatusBadgeView tone={status.tone} label={status.label} />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
      {records.length > 0 ? <Pagination offset={offset} limit={50} total={total} onChange={onOffsetChange} /> : null}
    </>
  );
}
