import { useState } from "react";
import { apiErrorMessage } from "../../api/api-error-message";
import { dialogNameFromSearch, searchWithDialog } from "../../navigation/dialog-url";
import { TenantCreateDialogView } from "./adapter/presentation/TenantCreateDialogView";
import { TenantOwnerDialogView } from "./adapter/presentation/TenantOwnerDialogView";
import { TenantsView } from "./adapter/presentation/TenantsView";
import { createTenant, replaceTenantOwner } from "./adapter/repository/tenantRepository";
import { useTenants } from "./adapter/repository/useTenants";
import {
  type TenantCreated,
  type TenantOwnerReplaced,
  type TenantRecord,
  tenantInputErrorMessage,
  validateTenantInput,
  validateTenantOwnerInput,
} from "./domain/tenant";

const dialogName = "create";

export function ManageTenantsPage() {
  const { tenants, loading, failed, setTenants } = useTenants();
  const [dialogOpen, setDialogOpen] = useState(() => dialogNameFromSearch(window.location.search) === dialogName);
  const [name, setName] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [ownerEmail, setOwnerEmail] = useState("");
  const [ownerTenant, setOwnerTenant] = useState<TenantRecord | null>(null);
  const [replaced, setReplaced] = useState<TenantOwnerReplaced | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [created, setCreated] = useState<TenantCreated | null>(null);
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
    setCreated(null);
    setName("");
    setOwnerName("");
    setOwnerEmail("");
    setErrorMessage(null);
    setDialogUrl(false);
  };
  const openOwner = (tenant: TenantRecord) => {
    setOwnerTenant(tenant);
    setOwnerName(tenant.ownerName ?? "");
    setOwnerEmail(tenant.ownerEmail);
    setReplaced(null);
    setErrorMessage(null);
  };
  const closeOwner = () => {
    setOwnerTenant(null);
    setReplaced(null);
    setOwnerName("");
    setOwnerEmail("");
    setErrorMessage(null);
  };
  const submitOwner = async () => {
    if (ownerTenant === null) return;
    const input = { ownerName: ownerName.trim(), ownerEmail: ownerEmail.trim() };
    const error = validateTenantOwnerInput(input);
    if (error) {
      setErrorMessage(tenantInputErrorMessage(error));
      return;
    }
    try {
      const result = await replaceTenantOwner(ownerTenant.id, input);
      setReplaced(result);
      setErrorMessage(null);
      setTenants(tenants.map((tenant) => (tenant.id === result.tenant.id ? result.tenant : tenant)));
    } catch (saveError) {
      setErrorMessage(apiErrorMessage(saveError, "Owner を変更できません"));
    }
  };
  const submit = async () => {
    const input = { name: name.trim(), ownerName: ownerName.trim(), ownerEmail: ownerEmail.trim() };
    const error = validateTenantInput(input);
    if (error) {
      setErrorMessage(tenantInputErrorMessage(error));
      return;
    }
    try {
      const result = await createTenant(input);
      setCreated(result);
      setErrorMessage(null);
      setTenants([...tenants, result.tenant]);
    } catch (saveError) {
      setErrorMessage(apiErrorMessage(saveError, "テナントを登録できません"));
    }
  };
  return (
    <>
      <TenantsView tenants={tenants} loading={loading} failed={failed} onOpenCreate={open} onOpenOwner={openOwner} />
      {ownerTenant ? (
        <TenantOwnerDialogView
          tenantName={ownerTenant.name}
          ownerName={ownerName}
          ownerEmail={ownerEmail}
          errorMessage={errorMessage}
          replaced={replaced}
          onOwnerNameChange={setOwnerName}
          onOwnerEmailChange={setOwnerEmail}
          onSubmit={submitOwner}
          onClose={closeOwner}
        />
      ) : null}
      {dialogOpen ? (
        <TenantCreateDialogView
          name={name}
          ownerName={ownerName}
          ownerEmail={ownerEmail}
          errorMessage={errorMessage}
          created={created}
          onNameChange={setName}
          onOwnerNameChange={setOwnerName}
          onOwnerEmailChange={setOwnerEmail}
          onSubmit={submit}
          onClose={close}
        />
      ) : null}
    </>
  );
}
