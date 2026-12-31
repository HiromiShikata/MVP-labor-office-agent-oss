import { Button } from "../../../../components/ui/button";
import { Input } from "../../../../components/ui/input";
import { ModalDialog } from "../../../../components/ui/modal-dialog";
import { Select } from "../../../../components/ui/select";
import type { ClientOption, OrganizationGroup } from "../../domain/organization";

type OrganizationCreateDialogViewProperties = {
  group: OrganizationGroup;
  departmentName: string;
  clientId: string | null;
  clients: ClientOption[];
  errorMessage: string | null;
  onDepartmentNameChange: (value: string) => void;
  onClientChange: (value: string | null) => void;
  onSubmit: () => void;
  onClose: () => void;
};
export function OrganizationCreateDialogView({
  group,
  departmentName,
  clientId,
  clients,
  errorMessage,
  onDepartmentNameChange,
  onClientChange,
  onSubmit,
  onClose,
}: OrganizationCreateDialogViewProperties) {
  return (
    <ModalDialog title={group === "client" ? "顧問先を組織に追加" : "所属組織を作成"} onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit();
        }}
      >
        {group === "client" ? (
          <div className="block text-sm">
            <label htmlFor="organization-client">顧問先</label>
            <Select
              id="organization-client"
              className="mt-1 block w-full"
              value={clientId ?? ""}
              onChange={(event) => onClientChange(event.target.value === "" ? null : event.target.value)}
            >
              <option value="">選択</option>
              {clients.map((client) => (
                <option key={client.id} value={client.id}>
                  {client.name}
                </option>
              ))}
            </Select>
          </div>
        ) : (
          <div className="block text-sm">
            <label htmlFor="organization-department-name">部署名</label>
            <Input
              id="organization-department-name"
              className="mt-1 block w-full"
              value={departmentName}
              onChange={(event) => onDepartmentNameChange(event.target.value)}
            />
          </div>
        )}
        {errorMessage ? (
          <p role="alert" className="text-sm text-[var(--color-destructive)]">
            {errorMessage}
          </p>
        ) : null}
        <div className="flex justify-end">
          <Button type="submit">追加</Button>
        </div>
      </form>
    </ModalDialog>
  );
}
