import { Button } from "../../../../components/ui/button";
import { Card } from "../../../../components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../../../../components/ui/table";
import { PageTitle, StateMessage } from "../../../shared";
import type { OrganizationOption, RoleOption, UserRecord } from "../../domain/user";
import { organizationNamesOfUser, roleLabelOfUser } from "../../domain/user";

type UsersViewProperties = {
  users: UserRecord[];
  roles: RoleOption[] | null;
  organizations: OrganizationOption[] | null;
  loading: boolean;
  failed: boolean;
  onOpenIssue: (() => void) | null;
  onOpenUpload: (() => void) | null;
  onOpenAccess: ((user: UserRecord) => void) | null;
  showList?: boolean;
};
export function UsersView({ users, roles, organizations, loading, failed, onOpenIssue, onOpenUpload, onOpenAccess, showList = true }: UsersViewProperties) {
  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <PageTitle>ユーザー管理</PageTitle>
        <div className="flex flex-wrap gap-2">
          {onOpenUpload ? (
            <Button variant="outline" type="button" onClick={onOpenUpload}>
              ユーザー情報のアップロード
            </Button>
          ) : null}
          {onOpenIssue ? (
            <Button variant="primary" type="button" onClick={onOpenIssue}>
              アカウントを発行
            </Button>
          ) : null}
        </div>
      </div>
      {loading ? <StateMessage state="loading-state">読み込み中</StateMessage> : null}
      {!loading && failed ? <StateMessage state="error-state">ユーザーを読み込めません</StateMessage> : null}
      {!loading && !failed && showList ? (
        <Card className="overflow-x-auto">
          <Table compactOnNarrow>
            <TableHeader className="hidden md:table-header-group">
              <TableRow>
                <TableHead>氏名</TableHead>
                <TableHead>メールアドレス</TableHead>
                {roles ? <TableHead>ロール</TableHead> : null}
                {organizations ? <TableHead>所属組織</TableHead> : null}
                {onOpenAccess ? <TableHead>変更</TableHead> : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.map((user) => (
                <TableRow key={user.id}>
                  <TableCell className="block py-1 font-semibold md:table-cell md:whitespace-nowrap md:py-2 md:font-normal">
                    {user.name ?? "（氏名なし）"}
                  </TableCell>
                  <TableCell className="block break-all py-1 md:table-cell md:py-2">{user.email}</TableCell>
                  {roles ? <TableCell className="block py-1 md:table-cell md:py-2">{roleLabelOfUser(user, roles, organizations ?? [])}</TableCell> : null}
                  {organizations ? (
                    <TableCell className="block py-1 md:table-cell md:py-2">{organizationNamesOfUser(user.id, organizations).join("、") || "未設定"}</TableCell>
                  ) : null}
                  {onOpenAccess ? (
                    <TableCell className="block py-1 md:table-cell md:py-2">
                      {user.fixedRole ? null : (
                        <Button variant="outline" type="button" aria-label={`${user.name ?? user.email} の権限を変更`} onClick={() => onOpenAccess(user)}>
                          権限
                        </Button>
                      )}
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
