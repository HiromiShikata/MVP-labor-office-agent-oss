import { Button } from "../../../../components/ui/button";
import { Select } from "../../../../components/ui/select";
import type { OrganizationRecord } from "../../../manage-organizations/domain/organization";

type OrganizationGrantSectionViewProperties = {
  title: string;
  selectId: string;
  selectLabel: string;
  addLabel: string;
  removeLabel: string;
  granted: OrganizationRecord[];
  addable: OrganizationRecord[];
  addingOrganizationId: string | null;
  onAddingOrganizationChange: (organizationId: string | null) => void;
  onAdd: () => void;
  onRemove: (organizationId: string) => void;
};
export function OrganizationGrantSectionView({
  title,
  selectId,
  selectLabel,
  addLabel,
  removeLabel,
  granted,
  addable,
  addingOrganizationId,
  onAddingOrganizationChange,
  onAdd,
  onRemove,
}: OrganizationGrantSectionViewProperties) {
  return (
    <section aria-label={title} className="space-y-3">
      <h2 className="text-sm font-semibold">{title}</h2>
      {granted.length === 0 ? (
        <p className="rounded-[var(--radius)] bg-slate-50 p-4 text-center text-sm">0 件</p>
      ) : (
        <ul className="space-y-2">
          {granted.map((organization) => (
            <li key={organization.id} className="flex items-center justify-between gap-3 text-sm">
              <span className="min-w-0 break-words">{organization.name}</span>
              <Button variant="outline" type="button" className="shrink-0" onClick={() => onRemove(organization.id)}>
                {removeLabel}
              </Button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex items-end gap-2">
        <div className="block min-w-0 flex-1 text-sm">
          <label htmlFor={selectId}>{selectLabel}</label>
          <Select
            id={selectId}
            className="mt-1 block w-full"
            value={addingOrganizationId ?? ""}
            onChange={(event) => onAddingOrganizationChange(event.target.value === "" ? null : event.target.value)}
          >
            <option value="">選択</option>
            {addable.map((organization) => (
              <option key={organization.id} value={organization.id}>
                {organization.name}
              </option>
            ))}
          </Select>
        </div>
        <Button variant="outline" type="button" className="shrink-0" disabled={addingOrganizationId === null} onClick={onAdd}>
          {addLabel}
        </Button>
      </div>
    </section>
  );
}
