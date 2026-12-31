import { Button } from "../../../../components/ui/button";
import { ModalDialog } from "../../../../components/ui/modal-dialog";
import type { ClientChoice, RoleOption } from "../../domain/user";

type UserAccessDialogViewProperties = {
  userName: string;
  roles: RoleOption[] | null;
  clients: ClientChoice[] | null;
  roleIds: string[];
  clientIds: string[];
  errorMessage: string | null;
  isAssignable: (role: RoleOption) => boolean;
  onRoleToggle: (roleId: string) => void;
  onClientToggle: (clientId: string) => void;
  onSubmit: () => void;
  onClose: () => void;
};
export function UserAccessDialogView({
  userName,
  roles,
  clients,
  roleIds,
  clientIds,
  errorMessage,
  isAssignable,
  onRoleToggle,
  onClientToggle,
  onSubmit,
  onClose,
}: UserAccessDialogViewProperties) {
  return (
    <ModalDialog title={`${userName} の権限`} onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit();
        }}
      >
        {roles ? (
          <fieldset className="space-y-2">
            <legend className="mb-2 text-sm font-semibold">ロール</legend>
            {roles.length === 0 ? <p className="text-sm">ロールはありません</p> : null}
            {roles.map((role) => (
              <label key={role.id} className="flex items-center gap-2 text-sm">
                <input type="checkbox" disabled={!isAssignable(role)} checked={roleIds.includes(role.id)} onChange={() => onRoleToggle(role.id)} />
                {role.name}
              </label>
            ))}
          </fieldset>
        ) : null}
        {clients ? (
          <fieldset className="space-y-2">
            <legend className="mb-2 text-sm font-semibold">担当する顧問先</legend>
            {clients.length === 0 ? <p className="text-sm">指定できる顧問先はありません</p> : null}
            {clients.map((client) => (
              <label key={client.id} className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={clientIds.includes(client.id)} onChange={() => onClientToggle(client.id)} />
                {client.name}
              </label>
            ))}
          </fieldset>
        ) : null}
        {errorMessage ? (
          <p role="alert" className="text-sm text-[var(--color-destructive)]">
            {errorMessage}
          </p>
        ) : null}
        <div className="flex justify-end">
          <Button type="submit">保存</Button>
        </div>
      </form>
    </ModalDialog>
  );
}
