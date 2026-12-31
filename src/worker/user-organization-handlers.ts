import type { Context } from "hono";
import { D1OrganizationRepository } from "../adapter/d1/D1OrganizationRepository";
import { D1RoleRepository } from "../adapter/d1/D1RoleRepository";
import { D1UserRepository } from "../adapter/d1/D1UserRepository";
import { checkRoleOperation } from "../domain/role/check-role-operation";
import { ROLE_OPERATION_LEGACY_SCOPES } from "../domain/role/role-operation";
import { replaceUserOrganizations, type UserOrganizationGrant } from "../domain/usecase/user-organization-replace";
import type { User } from "../domain/user/user";

type HandlerContext = Context<{ Bindings: { DB: D1Database }; Variables: { user: User | null } }>;

const replaceHandler = (grant: UserOrganizationGrant) => async (c: HandlerContext) => {
  const actor = c.get("user");
  if (!actor) return c.json({ error: "forbidden" }, 403);
  const body = (await c.req.json().catch(() => null)) as { organizationIds?: unknown } | null;
  if (!Array.isArray(body?.organizationIds) || body.organizationIds.some((id) => typeof id !== "string")) return c.json({ error: "invalid_request" }, 400);
  const operationGrants = actor.tenantId ? await new D1RoleRepository(c.env.DB).listOperationsForUser(actor.tenantId, actor.id) : [];
  const grantedScopes = actor.tenantId ? await new D1RoleRepository(c.env.DB).listScopesForUser(actor.tenantId, actor.id) : [];
  const operationVisibility =
    checkRoleOperation({
      actor,
      grantedScopes,
      grantedOperations: operationGrants,
      operation: "user-manage",
      visibility: "tenant",
      legacyScopes: ROLE_OPERATION_LEGACY_SCOPES,
    }) === "allowed" && operationGrants.some((grant) => grant.operation === "user-manage" && grant.visibility === "tenant")
      ? "tenant"
      : checkRoleOperation({
            actor,
            grantedScopes,
            grantedOperations: operationGrants,
            operation: "user-manage",
            visibility: "viewable-organizations",
            legacyScopes: ROLE_OPERATION_LEGACY_SCOPES,
          }) === "allowed" && operationGrants.some((grant) => grant.operation === "user-manage" && grant.visibility === "viewable-organizations")
        ? "viewable-organizations"
        : undefined;
  const organizationRepository = new D1OrganizationRepository(c.env.DB);
  const result = await replaceUserOrganizations(
    { organizationRepository, userRepository: new D1UserRepository(c.env.DB) },
    {
      actor,
      userId: c.req.param("id") ?? "",
      organizationIds: body.organizationIds as string[],
      grant,
      operationVisibility,
      legacyOrganizationScope: grantedScopes.includes("organization") || grantedScopes.includes("user-and-role"),
    },
  );
  if (!result.ok) return c.json({ error: result.error }, result.error === "organization_not_assigned" || result.error === "forbidden" ? 403 : 400);
  return c.json({ organizationIds: result.organizationIds });
};

export const userOrganizationMembershipHandler = replaceHandler("membership");
export const userOrganizationViewHandler = replaceHandler("view");
