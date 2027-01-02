import { useState } from "react";
import type { RoleOperation, RoleOperationVisibility } from "../../../domain/role/role-operation";
import { apiErrorMessage } from "../../api/api-error-message";
import { dialogNameFromSearch, searchWithDialog } from "../../navigation/dialog-url";
import { can, useSession } from "../../session/permissions";
import { RoleFormDialogView } from "./adapter/presentation/RoleFormDialogView";
import { RolesView } from "./adapter/presentation/RolesView";
import { createRole, deleteRole, updateRole } from "./adapter/repository/roleRepository";
import { useRoles } from "./adapter/repository/useRoles";
import { grantsOfSelection, type RoleRecord, type RoleSelection, roleInputErrorMessage, selectionOfRole, validateRoleInput } from "./domain/role";

const dialogName = "create";

export function ManageRolesPage() {
  const session = useSession();
  const canManage = can(session, "role-manage", "tenant");
  const { roles, loading, failed, setRoles } = useRoles();
  const [creating, setCreating] = useState(() => dialogNameFromSearch(window.location.search) === dialogName);
  const [editing, setEditing] = useState<RoleRecord | null>(null);
  const [name, setName] = useState("");
  const [selection, setSelection] = useState<RoleSelection>({});
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [listErrorMessage, setListErrorMessage] = useState<string | null>(null);
  const setDialogUrl = (open: boolean) => {
    const url = new URL(window.location.href);
    url.search = searchWithDialog(window.location.search, open ? dialogName : null);
    window.history.replaceState({}, "", url);
  };
  const close = () => {
    setCreating(false);
    setEditing(null);
    setName("");
    setSelection({});
    setErrorMessage(null);
    setDialogUrl(false);
  };
  const submit = async () => {
    const input = { name: name.trim(), scopes: [] as never[], operations: grantsOfSelection(selection) };
    const error = validateRoleInput(input);
    if (error) {
      setErrorMessage(roleInputErrorMessage(error));
      return;
    }
    try {
      if (editing) {
        const updated = await updateRole(editing.id, input);
        setRoles(roles.map((role) => (role.id === updated.id ? updated : role)));
      } else {
        const created = await createRole(input);
        setRoles([...roles, created]);
      }
      close();
    } catch (failure) {
      setErrorMessage(apiErrorMessage(failure, editing ? "ロールを保存できません" : "ロールを作成できません"));
    }
  };
  const remove = async (role: RoleRecord) => {
    if (!window.confirm(`ロール「${role.name}」を削除しますか`)) return;
    try {
      await deleteRole(role.id);
      setRoles(roles.filter((item) => item.id !== role.id));
      setListErrorMessage(null);
    } catch (failure) {
      setListErrorMessage(apiErrorMessage(failure, "ロールを削除できません"));
    }
  };
  const isSelectable = (operation: RoleOperation, visibility: RoleOperationVisibility) => can(session, operation, visibility);
  return (
    <>
      <RolesView
        roles={roles}
        loading={loading}
        failed={failed}
        canCreate={canManage}
        errorMessage={listErrorMessage}
        isEditable={(role) => grantsOfSelection(selectionOfRole(role)).every((grant) => isSelectable(grant.operation, grant.visibility))}
        onOpenCreate={() => {
          setCreating(true);
          setDialogUrl(true);
        }}
        onOpenEdit={(role) => {
          setEditing(role);
          setName(role.name);
          setSelection(selectionOfRole(role));
        }}
        onDelete={remove}
      />
      {canManage && (creating || editing) ? (
        <RoleFormDialogView
          title={editing ? "ロールを編集" : "ロールを作成"}
          submitLabel={editing ? "保存" : "作成"}
          name={name}
          selection={selection}
          errorMessage={errorMessage}
          isSelectable={isSelectable}
          onNameChange={setName}
          onVisibilityChange={(operation, visibility) =>
            setSelection((current) => {
              const next = { ...current };
              if (visibility) next[operation] = visibility;
              else delete next[operation];
              return next;
            })
          }
          onSubmit={submit}
          onClose={close}
        />
      ) : null}
    </>
  );
}
