import { Button } from "../../../../components/ui/button";
import { Input } from "../../../../components/ui/input";
import { ModalDialog } from "../../../../components/ui/modal-dialog";

export function OrganizationRenameDialogView({
  name,
  errorMessage,
  onNameChange,
  onSubmit,
  onClose,
}: {
  name: string;
  errorMessage: string | null;
  onNameChange: (value: string) => void;
  onSubmit: () => void;
  onClose: () => void;
}) {
  return (
    <ModalDialog title="所属組織の名前を変更" onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit();
        }}
      >
        <div className="block text-sm">
          <label htmlFor="organization-rename">部署名</label>
          <Input id="organization-rename" className="mt-1 block w-full" value={name} onChange={(event) => onNameChange(event.target.value)} />
        </div>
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
