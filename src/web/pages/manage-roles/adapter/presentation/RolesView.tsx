import { Button } from "../../../../components/ui/button";
import { Card } from "../../../../components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../../../../components/ui/table";
import { PageTitle, StateMessage } from "../../../shared";
import { type RoleRecord, roleSummary } from "../../domain/role";

type RolesViewProperties = {
  roles: RoleRecord[];
  loading: boolean;
  failed: boolean;
  canCreate: boolean;
  isEditable: (role: RoleRecord) => boolean;
  onOpenCreate: () => void;
  onOpenEdit: (role: RoleRecord) => void;
  onDelete: (role: RoleRecord) => void;
  errorMessage: string | null;
};
export function RolesView({ roles, loading, failed, canCreate, isEditable, onOpenCreate, onOpenEdit, onDelete, errorMessage }: RolesViewProperties) {
  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <PageTitle>ロールと権限</PageTitle>
        {canCreate ? (
          <Button variant="primary" type="button" onClick={onOpenCreate}>
            ロールを作成
          </Button>
        ) : null}
      </div>
      {errorMessage ? (
        <p role="alert" className="mb-4 text-[var(--color-destructive)]">
          {errorMessage}
        </p>
      ) : null}
      <Card className="mb-6 overflow-x-auto">
        <Table compactOnNarrow>
          <TableHeader>
            <TableRow>
              <TableHead>固定ロール</TableHead>
              <TableHead>管理できる範囲</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow>
              <TableCell>SuperAdmin</TableCell>
              <TableCell>全テナント（削除不可）</TableCell>
            </TableRow>
            <TableRow>
              <TableCell>Owner</TableCell>
              <TableCell>このテナント（削除不可）</TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </Card>
      {loading ? <StateMessage state="loading-state">読み込み中</StateMessage> : null}
      {!loading && failed ? <StateMessage state="error-state">ロールを読み込めません</StateMessage> : null}
      {!loading && !failed && roles.length === 0 ? <StateMessage state="empty-state">Owner が作成したロールはありません</StateMessage> : null}
      {!loading && !failed && roles.length > 0 ? (
        <Card className="overflow-x-auto">
          <Table compactOnNarrow>
            <TableHeader>
              <TableRow>
                <TableHead>ロール名</TableHead>
                <TableHead>操作と範囲</TableHead>
                {canCreate ? <TableHead>変更</TableHead> : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {roles.map((role) => (
                <TableRow key={role.id}>
                  <TableCell className="whitespace-nowrap align-top">{role.name}</TableCell>
                  <TableCell>
                    <ul>
                      {roleSummary(role).map((line) => (
                        <li key={line}>{line}</li>
                      ))}
                    </ul>
                  </TableCell>
                  {canCreate ? (
                    <TableCell className="align-top">
                      {isEditable(role) ? (
                        <div className="flex flex-wrap gap-2">
                          <Button variant="outline" type="button" aria-label={`${role.name} を編集`} onClick={() => onOpenEdit(role)}>
                            編集
                          </Button>
                          <Button variant="outline" type="button" aria-label={`${role.name} を削除`} onClick={() => onDelete(role)}>
                            削除
                          </Button>
                        </div>
                      ) : null}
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
