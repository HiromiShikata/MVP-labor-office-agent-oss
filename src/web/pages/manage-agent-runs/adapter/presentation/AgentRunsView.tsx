import { Card } from "../../../../components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../../../../components/ui/table";
import { Pagination, StateMessage } from "../../../shared";
import {
  type AgentRunRecord,
  agentRunConfidenceLabel,
  agentRunDecisionLabel,
  agentRunModelLabel,
  agentRunTargetLabel,
  agentRunTaskLabel,
} from "../../domain/agent-run";

export function AgentRunsView({
  records,
  offset,
  limit,
  total,
  onOffsetChange,
}: {
  records: AgentRunRecord[];
  offset: number;
  limit: number;
  total: number;
  onOffsetChange: (offset: number) => void;
}) {
  if (records.length === 0) return <StateMessage state="empty-state">AI 利用記録はありません</StateMessage>;
  return (
    <>
      <Card className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>日時</TableHead>
              <TableHead>内容</TableHead>
              <TableHead className="hidden md:table-cell">モデル</TableHead>
              <TableHead className="hidden md:table-cell">確信度</TableHead>
              <TableHead>判定</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {records.map((record) => (
              <TableRow data-testid="row" key={record.id}>
                <TableCell>
                  {new Date(record.createdAt).toLocaleString("ja-JP", {
                    timeZone: "Asia/Tokyo",
                    hourCycle: "h23",
                    year: "numeric",
                    month: "2-digit",
                    day: "2-digit",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </TableCell>
                <TableCell>
                  <div>{agentRunTargetLabel(record)}</div>
                  <div className="text-[var(--color-muted-foreground)]">{agentRunTaskLabel(record)}</div>
                </TableCell>
                <TableCell className="hidden md:table-cell">{agentRunModelLabel(record)}</TableCell>
                <TableCell className="hidden md:table-cell">{agentRunConfidenceLabel(record)}</TableCell>
                <TableCell className="whitespace-nowrap">{agentRunDecisionLabel(record.decision)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
      <Pagination offset={offset} limit={limit} total={total} onChange={onOffsetChange} />
    </>
  );
}
