import { Badge } from "../../../../components/ui/badge";
import { Button } from "../../../../components/ui/button";
import { Card } from "../../../../components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../../../../components/ui/table";
import { PageTitle, StateMessage } from "../../../shared";
import type { OrganizationGroup, OrganizationRecord } from "../../domain/organization";

type OrganizationsViewProperties = {
  group: OrganizationGroup;
  organizations: OrganizationRecord[];
  loading: boolean;
  failed: boolean;
  onOpenCreate: (() => void) | null;
  onOpenUpload: (() => void) | null;
  onOpenRename?: ((organization: OrganizationRecord) => void) | null;
  showList?: boolean;
};
const groupLabels: Record<OrganizationGroup, string> = { affiliation: "所属組織", client: "顧問先" };
export function OrganizationsView({
  group,
  organizations,
  loading,
  failed,
  onOpenCreate,
  onOpenUpload,
  onOpenRename = null,
  showList = true,
}: OrganizationsViewProperties) {
  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <PageTitle>組織管理</PageTitle>
        <div className="flex flex-wrap gap-2">
          {onOpenUpload ? (
            <Button variant="outline" type="button" onClick={onOpenUpload}>
              組織情報のアップロード
            </Button>
          ) : null}
          {onOpenCreate ? (
            <Button variant="primary" type="button" onClick={onOpenCreate}>
              {group === "client" ? "顧問先を組織に追加" : "所属組織を作成"}
            </Button>
          ) : null}
        </div>
      </div>
      <nav aria-label="組織の種類" className="mb-5 flex gap-2">
        {(Object.keys(groupLabels) as OrganizationGroup[]).map((key) => (
          <a
            key={key}
            href={`/manage/organizations?group=${key}`}
            aria-current={key === group ? "page" : undefined}
            className="rounded-[var(--radius)] border border-slate-300 px-4 py-2 text-sm aria-[current=page]:border-[var(--color-primary)] aria-[current=page]:bg-[var(--color-accent)] aria-[current=page]:font-semibold"
          >
            {groupLabels[key]}
          </a>
        ))}
      </nav>
      {showList && loading ? <StateMessage state="loading-state">読み込み中</StateMessage> : null}
      {showList && !loading && failed ? <StateMessage state="error-state">組織を読み込めません</StateMessage> : null}
      {showList && !loading && !failed && organizations.length === 0 ? (
        <StateMessage state="empty-state">{groupLabels[group]}はまだありません</StateMessage>
      ) : null}
      {showList && !loading && !failed && organizations.length > 0 ? (
        <Card className="overflow-x-auto">
          <Table compactOnNarrow>
            <TableHeader>
              <TableRow>
                <TableHead>名前</TableHead>
                <TableHead>種類</TableHead>
                <TableHead className="min-w-[4rem]">所属人数</TableHead>
                <TableHead className="min-w-[4rem]">閲覧できる人数</TableHead>
                {onOpenRename && group === "affiliation" ? <TableHead>変更</TableHead> : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {organizations.map((organization) => (
                <TableRow key={organization.id}>
                  <TableCell className="min-w-[4rem] sm:min-w-[8rem] [overflow-wrap:anywhere]">{organization.name}</TableCell>
                  <TableCell>
                    <Badge className="bg-slate-100 text-slate-800">{groupLabels[organization.kind === "client" ? "client" : "affiliation"]}</Badge>
                  </TableCell>
                  <TableCell className="whitespace-nowrap">{organization.memberUserIds.length}</TableCell>
                  <TableCell className="whitespace-nowrap">{organization.viewerUserIds.length}</TableCell>
                  {onOpenRename && group === "affiliation" ? (
                    <TableCell>
                      <Button
                        className="whitespace-nowrap"
                        variant="outline"
                        type="button"
                        aria-label={`${organization.name} の名前を変更`}
                        onClick={() => onOpenRename(organization)}
                      >
                        名前
                      </Button>
                    </TableCell>
                  ) : null}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      ) : null}
    </>
  );
}
