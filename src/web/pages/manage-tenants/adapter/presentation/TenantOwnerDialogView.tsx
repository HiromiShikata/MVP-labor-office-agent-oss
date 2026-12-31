import { Button } from "../../../../components/ui/button";
import { Input } from "../../../../components/ui/input";
import { ModalDialog } from "../../../../components/ui/modal-dialog";
import type { TenantOwnerReplaced } from "../../domain/tenant";

type TenantOwnerDialogViewProperties = {
  tenantName: string;
  ownerName: string;
  ownerEmail: string;
  errorMessage: string | null;
  replaced: TenantOwnerReplaced | null;
  onOwnerNameChange: (value: string) => void;
  onOwnerEmailChange: (value: string) => void;
  onSubmit: () => void;
  onClose: () => void;
};
export function TenantOwnerDialogView({
  tenantName,
  ownerName,
  ownerEmail,
  errorMessage,
  replaced,
  onOwnerNameChange,
  onOwnerEmailChange,
  onSubmit,
  onClose,
}: TenantOwnerDialogViewProperties) {
  if (replaced) {
    return (
      <ModalDialog title="Owner を変更しました" onClose={onClose}>
        <dl className="space-y-3 text-sm">
          <div>
            <dt className="text-slate-600">氏名</dt>
            <dd>{replaced.tenant.ownerName}</dd>
          </div>
          <div>
            <dt className="text-slate-600">メールアドレス</dt>
            <dd className="break-all">{replaced.tenant.ownerEmail}</dd>
          </div>
          {replaced.initialPassword ? (
            <div>
              <dt className="text-slate-600">初期パスワード（この画面を閉じると表示されません）</dt>
              <dd className="font-mono">{replaced.initialPassword}</dd>
            </div>
          ) : null}
        </dl>
      </ModalDialog>
    );
  }
  return (
    <ModalDialog title={`${tenantName} の Owner を変更`} onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit();
        }}
      >
        <div className="block text-sm">
          <label htmlFor="replace-owner-name">Owner の氏名</label>
          <Input id="replace-owner-name" className="mt-1 block w-full" value={ownerName} onChange={(event) => onOwnerNameChange(event.target.value)} />
        </div>
        <div className="block text-sm">
          <label htmlFor="replace-owner-email">Owner のメールアドレス</label>
          <Input
            id="replace-owner-email"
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
          <Button type="submit">変更</Button>
        </div>
      </form>
    </ModalDialog>
  );
}
