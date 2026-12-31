import { ROLE_OPERATIONS, type RoleOperation, type RoleOperationVisibility } from "../../../../../domain/role/role-operation";
import { Button } from "../../../../components/ui/button";
import { Input } from "../../../../components/ui/input";
import { ModalDialog } from "../../../../components/ui/modal-dialog";
import { Select } from "../../../../components/ui/select";
import { type RoleSelection, roleOperationLabels, visibilityLabels } from "../../domain/role";

type RoleFormDialogViewProperties = {
  title: string;
  submitLabel: string;
  name: string;
  selection: RoleSelection;
  errorMessage: string | null;
  isSelectable: (operation: RoleOperation, visibility: RoleOperationVisibility) => boolean;
  onNameChange: (value: string) => void;
  onVisibilityChange: (operation: RoleOperation, visibility: RoleOperationVisibility | null) => void;
  onSubmit: () => void;
  onClose: () => void;
};
export function RoleFormDialogView({
  title,
  submitLabel,
  name,
  selection,
  errorMessage,
  isSelectable,
  onNameChange,
  onVisibilityChange,
  onSubmit,
  onClose,
}: RoleFormDialogViewProperties) {
  return (
    <ModalDialog title={title} onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit();
        }}
      >
        <div className="block text-sm">
          <label htmlFor="role-name">ロール名</label>
          <Input id="role-name" className="mt-1 block w-full" value={name} onChange={(event) => onNameChange(event.target.value)} />
        </div>
        <fieldset className="space-y-2">
          <legend className="mb-2 text-sm font-semibold">操作と見られる範囲</legend>
          {ROLE_OPERATIONS.map((operation) => (
            <div key={operation} className="flex items-center justify-between gap-2 text-sm">
              <label htmlFor={`role-operation-${operation}`}>{roleOperationLabels[operation]}</label>
              <Select
                id={`role-operation-${operation}`}
                className="w-40 shrink-0 disabled:opacity-50"
                disabled={!isSelectable(operation, "viewable-organizations")}
                value={selection[operation] ?? ""}
                onChange={(event) => onVisibilityChange(operation, event.target.value === "" ? null : (event.target.value as RoleOperationVisibility))}
              >
                <option value="">なし</option>
                {(["viewable-organizations", "tenant"] as const).map((visibility) => (
                  <option key={visibility} value={visibility} disabled={!isSelectable(operation, visibility)}>
                    {visibilityLabels[visibility]}
                  </option>
                ))}
              </Select>
            </div>
          ))}
        </fieldset>
        {errorMessage ? (
          <p role="alert" className="text-sm text-[var(--color-destructive)]">
            {errorMessage}
          </p>
        ) : null}
        <div className="flex justify-end">
          <Button type="submit">{submitLabel}</Button>
        </div>
      </form>
    </ModalDialog>
  );
}
