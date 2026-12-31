import type { Context } from "hono";
import { D1OrganizationRepository } from "../adapter/d1/D1OrganizationRepository";
import { D1RoleRepository } from "../adapter/d1/D1RoleRepository";
import { checkRoleOperation } from "../domain/role/check-role-operation";
import type { PermissionScope } from "../domain/role/permission-scope";
import type { RoleOperationGrant } from "../domain/role/role-operation";
import { ROLE_OPERATION_LEGACY_SCOPES } from "../domain/role/role-operation";
import type { OrganizationSummary } from "../domain/usecase/adapter-interface/repository/organization-repository";
import { createOrganization, type OrganizationCreateInput } from "../domain/usecase/organization-create";
import { listOrganizations } from "../domain/usecase/organization-list";
import { updateOrganizationName } from "../domain/usecase/organization-update";
import { isOrganizationVisibleTo } from "../domain/usecase/organization-visibility";
import type { User } from "../domain/user/user";

type OrganizationResponse = Omit<OrganizationSummary, "tenantId">;
const toOrganizationResponse = ({ tenantId: _tenantId, ...organization }: OrganizationSummary): OrganizationResponse => organization;

type HandlerContext = Context<{ Bindings: { DB: D1Database }; Variables: { user: User | null } }>;

const operationVisibilityFor = async (actor: User, db: D1Database) => {
  const operationGrants: RoleOperationGrant[] = actor.tenantId ? await new D1RoleRepository(db).listOperationsForUser(actor.tenantId, actor.id) : [];
  const grantedScopes: PermissionScope[] = actor.tenantId ? await new D1RoleRepository(db).listScopesForUser(actor.tenantId, actor.id) : [];
  const canManageTenant =
    checkRoleOperation({
      actor,
      grantedScopes,
      grantedOperations: operationGrants,
      operation: "organization-manage",
      visibility: "tenant",
      legacyScopes: ROLE_OPERATION_LEGACY_SCOPES,
    }) === "allowed";
  const canManageViewable =
    checkRoleOperation({
      actor,
      grantedScopes,
      grantedOperations: operationGrants,
      operation: "organization-manage",
      visibility: "viewable-organizations",
      legacyScopes: ROLE_OPERATION_LEGACY_SCOPES,
    }) === "allowed";
  if (canManageTenant && operationGrants.some((grant) => grant.operation === "organization-manage" && grant.visibility === "tenant")) return "tenant" as const;
  if (canManageViewable && operationGrants.some((grant) => grant.operation === "organization-manage" && grant.visibility === "viewable-organizations"))
    return "viewable-organizations" as const;
  return undefined;
};

export const organizationListHandler = async (c: HandlerContext) => {
  const actor = c.get("user");
  if (!actor) return c.json({ error: "forbidden" }, 403);
  const operationVisibility = await operationVisibilityFor(actor, c.env.DB);
  const result = await listOrganizations({ organizationRepository: new D1OrganizationRepository(c.env.DB) }, { actor, operationVisibility });
  if (!result.ok) return c.json({ error: result.error }, 403);
  return c.json({ organizations: result.organizations.map(toOrganizationResponse) });
};

export const organizationFindHandler = async (c: HandlerContext) => {
  const actor = c.get("user");
  if (!actor?.tenantId) return c.json({ error: "forbidden" }, 403);
  const organizations = await new D1OrganizationRepository(c.env.DB).listSummariesByTenant(actor.tenantId);
  const organization = organizations.find((item) => item.id === c.req.param("id"));
  const operationVisibility = await operationVisibilityFor(actor, c.env.DB);
  if (!organization || !isOrganizationVisibleTo(actor, organization, operationVisibility)) return c.json({ error: "not_found" }, 404);
  return c.json({ organization: toOrganizationResponse(organization) });
};

const parseCreateInput = (body: unknown): OrganizationCreateInput | null => {
  if (typeof body !== "object" || body === null) return null;
  const input = body as { kind?: unknown; name?: unknown; clientId?: unknown };
  if (input.kind === "department" && typeof input.name === "string") return { kind: "department", name: input.name };
  if (input.kind === "client" && typeof input.clientId === "string") return { kind: "client", clientId: input.clientId };
  return null;
};

export const organizationCreateHandler = async (c: HandlerContext) => {
  const actor = c.get("user");
  if (!actor) return c.json({ error: "forbidden" }, 403);
  const operationVisibility = await operationVisibilityFor(actor, c.env.DB);
  if (operationVisibility === "viewable-organizations") return c.json({ error: "forbidden" }, 403);
  const input = parseCreateInput(await c.req.json().catch(() => null));
  if (!input) return c.json({ error: "invalid_request" }, 400);
  const result = await createOrganization({ organizationRepository: new D1OrganizationRepository(c.env.DB) }, { actor, input }, new Date().toISOString(), () =>
    crypto.randomUUID(),
  );
  if (!result.ok) return c.json({ error: result.error }, result.error === "forbidden" ? 403 : 400);
  return c.json({ organization: toOrganizationResponse(result.organization) }, 201);
};

export const organizationUpdateHandler = async (c: HandlerContext) => {
  const actor = c.get("user");
  if (!actor) return c.json({ error: "forbidden" }, 403);
  const body = (await c.req.json().catch(() => null)) as { name?: unknown } | null;
  if (typeof body?.name !== "string") return c.json({ error: "invalid_request" }, 400);
  const operationVisibility = await operationVisibilityFor(actor, c.env.DB);
  const result = await updateOrganizationName(
    { organizationRepository: new D1OrganizationRepository(c.env.DB) },
    { actor, organizationId: c.req.param("id") ?? "", name: body.name, operationVisibility },
    new Date().toISOString(),
  );
  if (result.ok) return c.json({ organization: toOrganizationResponse(result.organization) });
  const status = result.error === "forbidden" || result.error === "organization_not_assigned" ? 403 : result.error === "organization_not_found" ? 404 : 400;
  return c.json({ error: result.error }, status);
};
