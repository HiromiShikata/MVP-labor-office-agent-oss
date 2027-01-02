import { Button } from "../../../../components/ui/button";
import { Input } from "../../../../components/ui/input";
import { ModalDialog } from "../../../../components/ui/modal-dialog";
import type { TenantCreated } from "../../domain/tenant";

type TenantCreateDialogViewProperties = {
  name: string;
  ownerName: string;
  ownerEmail: string;
  errorMessage: string | null;
  created: TenantCreated | null;
  onNameChange: (value: string) => void;
  onOwnerNameChange: (value: string) => void;
  onOwnerEmailChange: (value: string) => void;
  onSubmit: () => void;
  onClose: () => void;
};
export function TenantCreateDialogView({
  name,
  ownerName,
  ownerEmail,
  errorMessage,
  created,
  onNameChange,
  onOwnerNameChange,
  onOwnerEmailChange,
  onSubmit,
  onClose,
}: TenantCreateDialogViewProperties) {
  if (created) {
    return (
      <ModalDialog title="テナントを登録しました" onClose={onClose}>
        <dl className="space-y-3 text-sm">
          <div>
            <dt className="text-slate-600">事務所名</dt>
            <dd>{created.tenant.name}</dd>
          </div>
          <div>
            <dt className="text-slate-600">Owner の氏名</dt>
            <dd>{created.tenant.ownerName}</dd>
          </div>
          <div>
            <dt className="text-slate-600">Owner のメールアドレス</dt>
            <dd>{created.tenant.ownerEmail}</dd>
          </div>
          <div>
            <dt className="text-slate-600">初期パスワード（この画面を閉じると表示されません）</dt>
            <dd className="font-mono">{created.initialPassword}</dd>
          </div>
        </dl>
      </ModalDialog>
    );
  }
  return (
    <ModalDialog title="テナントを登録" onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit();
        }}
      >
        <div className="block text-sm">
          <label htmlFor="tenant-name">事務所名</label>
          <Input id="tenant-name" className="mt-1 block w-full" value={name} onChange={(event) => onNameChange(event.target.value)} />
        </div>
        <div className="block text-sm">
          <label htmlFor="tenant-owner-name">Owner の氏名</label>
          <Input id="tenant-owner-name" className="mt-1 block w-full" value={ownerName} onChange={(event) => onOwnerNameChange(event.target.value)} />
        </div>
        <div className="block text-sm">
          <label htmlFor="tenant-owner-email">Owner のメールアドレス</label>
          <Input
            id="tenant-owner-email"
            className="mt-1 block w-full"
            type="email"
            value={ownerEmail}
            onChange={(event) => onOwnerEmailChange(event.target.value)}
          />
        </div>
        {errorMessage ? (
          <p role="alert" className="text-sm text-[var(--color-destructive)]">
            {errorMessage}
          </p>
        ) : null}
        <div className="flex justify-end">
          <Button type="submit">登録</Button>
        </div>
      </form>
    </ModalDialog>
  );
}
