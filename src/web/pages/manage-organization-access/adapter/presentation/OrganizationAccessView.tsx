import { Card, CardContent, CardHeader, CardTitle } from "../../../../components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../../../../components/ui/table";
import type { OrganizationRecord } from "../../../manage-organizations/domain/organization";
import { PageTitle, StateMessage } from "../../../shared";
import type { AccessUser } from "../../domain/organizationAccess";
import { OrganizationGrantSectionView } from "./OrganizationGrantSectionView";

export type MembershipEditing = {
  granted: OrganizationRecord[];
  addable: OrganizationRecord[];
  addingOrganizationId: string | null;
  onAddingOrganizationChange: (organizationId: string | null) => void;
  onAdd: () => void;
  onRemove: (organizationId: string) => void;
};

type OrganizationAccessViewProperties = {
  users: AccessUser[];
  selectedUserId: string | null;
  viewableOrganizations: OrganizationRecord[];
  addableOrganizations: OrganizationRecord[];
  affiliationNames: string[];
  addingOrganizationId: string | null;
  loading: boolean;
  failed: boolean;
  onSelectUser: (userId: string) => void;
  onAddingOrganizationChange: (organizationId: string | null) => void;
  onAddOrganization: () => void;
  onRemoveOrganization: (organizationId: string) => void;
  membership?: MembershipEditing | null;
  errorMessage?: string | null;
};
export function OrganizationAccessView({
  users,
  selectedUserId,
  viewableOrganizations,
  addableOrganizations,
  affiliationNames,
  addingOrganizationId,
  loading,
  failed,
  onSelectUser,
  onAddingOrganizationChange,
  onAddOrganization,
  onRemoveOrganization,
  membership = null,
  errorMessage = null,
}: OrganizationAccessViewProperties) {
  const selectedUser = users.find((user) => user.id === selectedUserId) ?? null;
  return (
    <>
      <PageTitle>閲覧できる組織</PageTitle>
      {loading ? <StateMessage state="loading-state">読み込み中</StateMessage> : null}
      {!loading && failed ? <StateMessage state="error-state">閲覧できる組織を読み込めません</StateMessage> : null}
      {!loading && !failed ? (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <Card className="overflow-x-auto">
            <Table compactOnNarrow>
              <TableHeader>
                <TableRow>
                  <TableHead>利用者</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {users.map((user) => (
                  <TableRow key={user.id}>
                    <TableCell>
                      <button
                        type="button"
                        aria-pressed={user.id === selectedUserId}
                        className="w-full text-left underline-offset-2 aria-[pressed=true]:font-semibold aria-[pressed=true]:underline"
                        onClick={() => onSelectUser(user.id)}
                      >
                        {user.name ?? user.email}
                      </button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
          {selectedUser ? (
            <Card>
              <CardHeader>
                <CardTitle>{selectedUser.name ?? selectedUser.email}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {membership ? (
                  <OrganizationGrantSectionView
                    title="所属組織の設定"
                    selectId="membership-organization"
                    selectLabel="所属させる組織"
                    addLabel="所属に追加"
                    removeLabel="所属から外す"
                    {...membership}
                  />
                ) : (
                  <p className="text-sm">所属組織: {affiliationNames.length > 0 ? affiliationNames.join("、") : "未設定"}</p>
                )}
                <OrganizationGrantSectionView
                  title="閲覧できる組織の設定"
                  selectId="access-organization"
                  selectLabel="組織"
                  addLabel="組織を追加"
                  removeLabel="外す"
                  granted={viewableOrganizations}
                  addable={addableOrganizations}
                  addingOrganizationId={addingOrganizationId}
                  onAddingOrganizationChange={onAddingOrganizationChange}
                  onAdd={onAddOrganization}
                  onRemove={onRemoveOrganization}
                />
                {errorMessage ? (
                  <p role="alert" className="text-sm text-[var(--color-destructive)]">
                    {errorMessage}
                  </p>
                ) : null}
              </CardContent>
            </Card>
          ) : (
            <StateMessage state="empty-state">利用者を選択してください</StateMessage>
          )}
        </div>
      ) : null}
    </>
  );
}
