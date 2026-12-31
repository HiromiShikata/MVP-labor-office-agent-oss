import { Button } from "../../../../components/ui/button";
import { Input } from "../../../../components/ui/input";
import { ModalDialog } from "../../../../components/ui/modal-dialog";
import { Select } from "../../../../components/ui/select";
import { type IssuedUser, isClientContactAffiliation, type OrganizationOption, type RoleOption } from "../../domain/user";

type UserIssueDialogViewProperties = {
  name: string;
  email: string;
  organizationId: string | null;
  roleId: string | null;
  roles: RoleOption[];
  organizations: OrganizationOption[];
  errorMessage: string | null;
  issued: IssuedUser | null;
  onNameChange: (value: string) => void;
  onEmailChange: (value: string) => void;
  onOrganizationChange: (value: string | null) => void;
  onRoleChange: (value: string | null) => void;
  onSubmit: () => void;
  onClose: () => void;
};
export function UserIssueDialogView({
  name,
  email,
  organizationId,
  roleId,
  roles,
  organizations,
  errorMessage,
  issued,
  onNameChange,
  onEmailChange,
  onOrganizationChange,
  onRoleChange,
  onSubmit,
  onClose,
}: UserIssueDialogViewProperties) {
  if (issued) {
    return (
      <ModalDialog title="アカウントを発行しました" onClose={onClose}>
        <dl className="space-y-3 text-sm">
          <div>
            <dt className="text-slate-600">氏名</dt>
            <dd>{issued.name}</dd>
          </div>
          <div>
            <dt className="text-slate-600">メールアドレス</dt>
            <dd>{issued.email}</dd>
          </div>
          <div>
            <dt className="text-slate-600">初期パスワード（この画面を閉じると表示されません。保存されていません）</dt>
            <dd className="font-mono">{issued.initialPassword}</dd>
          </div>
        </dl>
      </ModalDialog>
    );
  }
  const clientContact = isClientContactAffiliation(organizationId, organizations);
  const noRoles = roles.length === 0;
  const organizationGroups = [
    { label: "部署", options: organizations.filter((organization) => organization.kind === "department") },
    { label: "顧問先", options: organizations.filter((organization) => organization.kind === "client") },
  ].filter((group) => group.options.length > 0);
  return (
    <ModalDialog title="アカウント発行" onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit();
        }}
      >
        <div className="block text-sm">
          <label htmlFor="user-name">氏名</label>
          <Input id="user-name" className="mt-1 block w-full" value={name} onChange={(event) => onNameChange(event.target.value)} />
        </div>
        <div className="block text-sm">
          <label htmlFor="user-email">メールアドレス</label>
          <Input id="user-email" className="mt-1 block w-full" type="email" value={email} onChange={(event) => onEmailChange(event.target.value)} />
        </div>
        <div className="block text-sm">
          <label htmlFor="user-organization">所属組織</label>
          <Select
            id="user-organization"
            className="mt-1 block w-full"
            value={organizationId ?? ""}
            onChange={(event) => onOrganizationChange(event.target.value === "" ? null : event.target.value)}
          >
            <option value="">未設定</option>
            {organizationGroups.map((group) => (
              <optgroup key={group.label} label={group.label}>
                {group.options.map((organization) => (
                  <option key={organization.id} value={organization.id}>
                    {organization.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </Select>
        </div>
        {clientContact ? (
          <dl className="text-sm">
            <dt>ロール</dt>
            <dd className="mt-1">顧問先の担当者</dd>
          </dl>
        ) : (
          <div className="block text-sm">
            <label htmlFor="user-role">ロール</label>
            <Select
              id="user-role"
              className="mt-1 block w-full"
              disabled={noRoles}
              value={roleId ?? ""}
              onChange={(event) => onRoleChange(event.target.value === "" ? null : event.target.value)}
            >
              {noRoles ? <option value="">選択できるロールはありません</option> : <option value="">選択</option>}
              {roles.map((role) => (
                <option key={role.id} value={role.id}>
                  {role.name}
                </option>
              ))}
            </Select>
          </div>
        )}
        {errorMessage ? (
          <p role="alert" className="text-sm text-[var(--color-destructive)]">
            {errorMessage}
          </p>
        ) : null}
        <div className="flex justify-end">
          <Button type="submit" disabled={!clientContact && noRoles}>
            発行
          </Button>
        </div>
      </form>
    </ModalDialog>
  );
}
