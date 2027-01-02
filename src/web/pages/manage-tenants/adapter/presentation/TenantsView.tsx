import { Button } from "../../../../components/ui/button";
import { Card } from "../../../../components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../../../../components/ui/table";
import { PageTitle, StateMessage } from "../../../shared";
import type { TenantRecord } from "../../domain/tenant";

type TenantsViewProperties = {
  tenants: TenantRecord[];
  loading: boolean;
  failed: boolean;
  onOpenCreate: () => void;
  onOpenOwner?: (tenant: TenantRecord) => void;
};
export function TenantsView({ tenants, loading, failed, onOpenCreate, onOpenOwner }: TenantsViewProperties) {
  return (
    <>
      <div className="mb-6 flex items-center justify-between">
        <PageTitle>テナント管理</PageTitle>
        <Button variant="primary" type="button" onClick={onOpenCreate}>
          テナントを登録
        </Button>
      </div>
      {loading ? <StateMessage state="loading-state">読み込み中</StateMessage> : null}
      {!loading && failed ? <StateMessage state="error-state">テナントを読み込めません</StateMessage> : null}
      {!loading && !failed && tenants.length === 0 ? <StateMessage state="empty-state">テナントはまだありません</StateMessage> : null}
      {!loading && !failed && tenants.length > 0 ? (
        <Card className="overflow-hidden">
          <Table compactOnNarrow>
            <TableHeader>
              <TableRow>
                <TableHead>事務所名</TableHead>
                <TableHead>Owner</TableHead>
                {onOpenOwner ? <TableHead>変更</TableHead> : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {tenants.map((tenant) => (
                <TableRow key={tenant.id}>
                  <TableCell>{tenant.name}</TableCell>
                  <TableCell>
                    {tenant.ownerName ? <div>{tenant.ownerName}</div> : null}
                    <div className="[overflow-wrap:anywhere]">
                      {tenant.ownerEmail.slice(0, tenant.ownerEmail.indexOf("@") + 1)}
                      <wbr />
                      {tenant.ownerEmail.slice(tenant.ownerEmail.indexOf("@") + 1)}
                    </div>
                  </TableCell>
                  {onOpenOwner ? (
                    <TableCell>
                      <Button variant="outline" type="button" aria-label={`${tenant.name} の Owner を変更`} onClick={() => onOpenOwner(tenant)}>
                        Owner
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
