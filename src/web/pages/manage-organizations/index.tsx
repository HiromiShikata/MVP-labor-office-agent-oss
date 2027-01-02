import { useState } from "react";
import { apiErrorMessage } from "../../api/api-error-message";
import { useCsvImport } from "../../api/use-csv-import";
import { dialogNameFromSearch, searchWithDialog } from "../../navigation/dialog-url";
import { can, useSession } from "../../session/permissions";
import { CsvImportDialogView } from "../shared";
import { OrganizationCreateDialogView } from "./adapter/presentation/OrganizationCreateDialogView";
import { OrganizationRenameDialogView } from "./adapter/presentation/OrganizationRenameDialogView";
import { OrganizationsView } from "./adapter/presentation/OrganizationsView";
import { createOrganization, renameOrganization } from "./adapter/repository/organizationRepository";
import { useOrganizations } from "./adapter/repository/useOrganizations";
import { clientsWithoutOrganization, type OrganizationRecord, organizationGroupFromSearch, validateDepartmentName } from "./domain/organization";
import { organizationImportErrorLabel } from "./domain/organization-import";

const dialogName = "create";
const uploadDialogName = "upload";

export function ManageOrganizationsPage() {
  const group = organizationGroupFromSearch(window.location.search);
  const session = useSession();
  const canList = can(session, "organization-manage");
  const canCreate = can(session, "organization-manage", "tenant");
  const canUpload = can(session, "organization-manage", "tenant");
  const { organizations, clients, loading, failed, reload } = useOrganizations({ list: canList, clients: canCreate });
  const upload = useCsvImport("/api/organizations/import", reload);
  const [uploadOpen, setUploadOpen] = useState(() => dialogNameFromSearch(window.location.search) === uploadDialogName);
  const [dialogOpen, setDialogOpen] = useState(() => dialogNameFromSearch(window.location.search) === dialogName);
  const [departmentName, setDepartmentName] = useState("");
  const [clientId, setClientId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<OrganizationRecord | null>(null);
  const [newName, setNewName] = useState("");
  const [renameError, setRenameError] = useState<string | null>(null);
  const submitRename = async () => {
    if (renaming === null) return;
    if (validateDepartmentName(newName)) {
      setRenameError("部署名を入力してください");
      return;
    }
    try {
      await renameOrganization(renaming.id, newName.trim());
      setRenaming(null);
      reload();
    } catch (failure) {
      setRenameError(apiErrorMessage(failure, "名前を変更できません"));
    }
  };
  const setDialogUrl = (open: boolean) => {
    const url = new URL(window.location.href);
    url.search = searchWithDialog(window.location.search, open ? dialogName : null);
    window.history.replaceState({}, "", url);
  };
  const setUploadUrl = (open: boolean) => {
    const url = new URL(window.location.href);
    url.search = searchWithDialog(window.location.search, open ? uploadDialogName : null);
    window.history.replaceState({}, "", url);
  };
  const closeUpload = () => {
    upload.close();
    setUploadOpen(false);
    setUploadUrl(false);
  };
  const close = () => {
    setDialogOpen(false);
    setDepartmentName("");
    setClientId(null);
    setErrorMessage(null);
    setDialogUrl(false);
  };
  const submit = async () => {
    try {
      if (group === "client") {
        if (clientId === null) {
          setErrorMessage("顧問先を選択してください");
          return;
        }
        await createOrganization({ kind: "client", clientId });
      } else {
        const error = validateDepartmentName(departmentName);
        if (error) {
          setErrorMessage("部署名を入力してください");
          return;
        }
        await createOrganization({ kind: "department", name: departmentName.trim() });
      }
      reload();
      close();
    } catch (failure) {
      setErrorMessage(apiErrorMessage(failure, "組織を追加できません"));
    }
  };
  const visibleOrganizations = organizations.filter((organization) =>
    group === "client" ? organization.kind === "client" : organization.kind === "department",
  );
  return (
    <>
      <OrganizationsView
        group={group}
        organizations={visibleOrganizations}
        loading={loading}
        failed={failed}
        showList={canList}
        onOpenRename={
          canList
            ? (organization) => {
                setRenaming(organization);
                setNewName(organization.name);
                setRenameError(null);
              }
            : null
        }
        onOpenCreate={
          canCreate
            ? () => {
                setDialogOpen(true);
                setDialogUrl(true);
              }
            : null
        }
        onOpenUpload={
          canUpload
            ? () => {
                setUploadOpen(true);
                setUploadUrl(true);
              }
            : null
        }
      />
      {renaming ? (
        <OrganizationRenameDialogView
          name={newName}
          errorMessage={renameError}
          onNameChange={setNewName}
          onSubmit={submitRename}
          onClose={() => setRenaming(null)}
        />
      ) : null}
      {canCreate && dialogOpen ? (
        <OrganizationCreateDialogView
          group={group}
          departmentName={departmentName}
          clientId={clientId}
          clients={group === "client" ? clientsWithoutOrganization(clients, organizations) : []}
          errorMessage={errorMessage}
          onDepartmentNameChange={setDepartmentName}
          onClientChange={setClientId}
          onSubmit={submit}
          onClose={close}
        />
      ) : null}
      {canUpload && uploadOpen ? (
        <CsvImportDialogView
          title={group === "client" ? "顧問先のアップロード" : "所属組織のアップロード"}
          rows={upload.rows}
          committed={upload.committed}
          errorMessage={upload.errorMessage}
          errorLabel={organizationImportErrorLabel}
          onFileChange={upload.chooseFile}
          onConfirm={upload.confirm}
          onClose={closeUpload}
        />
      ) : null}
    </>
  );
}
