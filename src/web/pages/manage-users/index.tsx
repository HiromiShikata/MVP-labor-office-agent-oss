import { useState } from "react";
import { apiErrorMessage } from "../../api/api-error-message";
import { useCsvImport } from "../../api/use-csv-import";
import { dialogNameFromSearch, searchWithDialog } from "../../navigation/dialog-url";
import { can, useSession } from "../../session/permissions";
import { grantsOfSelection, selectionOfRole } from "../manage-roles/domain/role";
import { CsvImportDialogView } from "../shared";
import { UserAccessDialogView } from "./adapter/presentation/UserAccessDialogView";
import { UserIssueDialogView } from "./adapter/presentation/UserIssueDialogView";
import { UsersView } from "./adapter/presentation/UsersView";
import { issueUser, replaceUserClients, replaceUserRoles } from "./adapter/repository/userManagementRepository";
import { useUserManagement } from "./adapter/repository/useUserManagement";
import {
  type IssuedUser,
  isClientContactAffiliation,
  type UserIssueInput,
  type UserRecord,
  userIssueErrorMessage,
  validateUserIssueInput,
} from "./domain/user";
import { userImportErrorLabel } from "./domain/user-import";

const dialogName = "issue";
const uploadDialogName = "upload";

export function ManageUsersPage() {
  const session = useSession();
  const canList = can(session, "user-manage") || can(session, "role-manage") || can(session, "organization-manage");
  const canIssue = can(session, "user-manage", "tenant");
  const canUpload = can(session, "user-manage", "tenant");
  const canAssignRoles = can(session, "role-manage") || can(session, "user-manage", "tenant");
  const canAssignClients = can(session, "user-manage");
  const canReadRoles = can(session, "role-manage") || can(session, "user-manage", "tenant");
  const canReadOrganizations = can(session, "user-manage") || can(session, "organization-manage");
  const { users, roles, organizations, clients, loading, failed, reload } = useUserManagement({
    users: canList,
    roles: canList && canReadRoles,
    organizations: canList && canReadOrganizations,
    clients: canList && canAssignClients,
  });
  const [accessUser, setAccessUser] = useState<UserRecord | null>(null);
  const [accessRoleIds, setAccessRoleIds] = useState<string[]>([]);
  const [accessClientIds, setAccessClientIds] = useState<string[]>([]);
  const [accessError, setAccessError] = useState<string | null>(null);
  const openAccess = (user: UserRecord) => {
    setAccessUser(user);
    setAccessRoleIds(user.roleIds);
    setAccessClientIds(user.clientIds ?? []);
    setAccessError(null);
  };
  const toggle = (ids: string[], id: string) => (ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id]);
  const saveAccess = async () => {
    if (accessUser === null) return;
    const access = { userId: accessUser.id, roleIds: accessRoleIds, clientIds: accessClientIds };
    try {
      if (canAssignRoles && canReadRoles) await replaceUserRoles(access);
      if (canAssignClients) await replaceUserClients(access);
      setAccessUser(null);
      reload();
    } catch (failure) {
      setAccessError(apiErrorMessage(failure, "権限を保存できません"));
    }
  };
  const upload = useCsvImport("/api/users/import", reload);
  const [uploadOpen, setUploadOpen] = useState(() => dialogNameFromSearch(window.location.search) === uploadDialogName);
  const [dialogOpen, setDialogOpen] = useState(() => dialogNameFromSearch(window.location.search) === dialogName);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [organizationId, setOrganizationId] = useState<string | null>(null);
  const [roleId, setRoleId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [issued, setIssued] = useState<IssuedUser | null>(null);
  const setDialogUrl = (open: boolean) => {
    const url = new URL(window.location.href);
    url.search = searchWithDialog(window.location.search, open ? dialogName : null);
    window.history.replaceState({}, "", url);
  };
  const open = () => {
    setDialogOpen(true);
    setDialogUrl(true);
  };
  const close = () => {
    setDialogOpen(false);
    setIssued(null);
    setName("");
    setEmail("");
    setOrganizationId(null);
    setRoleId(null);
    setErrorMessage(null);
    setDialogUrl(false);
    reload();
  };
  const setUploadUrl = (open: boolean) => {
    const url = new URL(window.location.href);
    url.search = searchWithDialog(window.location.search, open ? uploadDialogName : null);
    window.history.replaceState({}, "", url);
  };
  const openUpload = () => {
    setUploadOpen(true);
    setUploadUrl(true);
  };
  const closeUpload = () => {
    upload.close();
    setUploadOpen(false);
    setUploadUrl(false);
  };
  const submit = async () => {
    const clientContact = isClientContactAffiliation(organizationId, organizations);
    const input: UserIssueInput = { name, email, roleId: clientContact ? null : roleId, organizationId };
    const error = validateUserIssueInput(input, clientContact);
    if (error) {
      setErrorMessage(userIssueErrorMessage(error));
      return;
    }
    try {
      setIssued(await issueUser(input));
      setErrorMessage(null);
    } catch (failure) {
      setErrorMessage(apiErrorMessage(failure, "アカウントを発行できません"));
    }
  };
  return (
    <>
      <UsersView
        users={users}
        roles={canReadRoles ? roles : null}
        organizations={canReadOrganizations ? organizations : null}
        loading={loading}
        failed={failed}
        showList={canList}
        onOpenIssue={canIssue ? open : null}
        onOpenUpload={canUpload ? openUpload : null}
        onOpenAccess={(canAssignRoles && canReadRoles) || canAssignClients ? openAccess : null}
      />
      {accessUser ? (
        <UserAccessDialogView
          userName={accessUser.name ?? accessUser.email}
          roles={canAssignRoles && canReadRoles ? roles : null}
          clients={canAssignClients ? clients : null}
          roleIds={accessRoleIds}
          clientIds={accessClientIds}
          errorMessage={accessError}
          isAssignable={(role) => grantsOfSelection(selectionOfRole(role)).every((grant) => can(session, grant.operation, grant.visibility))}
          onRoleToggle={(id) => setAccessRoleIds((current) => toggle(current, id))}
          onClientToggle={(id) => setAccessClientIds((current) => toggle(current, id))}
          onSubmit={saveAccess}
          onClose={() => setAccessUser(null)}
        />
      ) : null}
      {canIssue && dialogOpen ? (
        <UserIssueDialogView
          name={name}
          email={email}
          organizationId={organizationId}
          roleId={roleId}
          roles={roles}
          organizations={organizations}
          errorMessage={errorMessage}
          issued={issued}
          onNameChange={setName}
          onEmailChange={setEmail}
          onOrganizationChange={setOrganizationId}
          onRoleChange={setRoleId}
          onSubmit={submit}
          onClose={close}
        />
      ) : null}
      {canUpload && uploadOpen ? (
        <CsvImportDialogView
          title="ユーザー情報のアップロード"
          rows={upload.rows}
          committed={upload.committed}
          errorMessage={upload.errorMessage}
          errorLabel={userImportErrorLabel}
          onFileChange={upload.chooseFile}
          onConfirm={upload.confirm}
          onClose={closeUpload}
        />
      ) : null}
    </>
  );
}
