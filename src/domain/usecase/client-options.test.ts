import { describe, expect, it, vi } from "vitest";
import type { PermissionScope } from "../role/permission-scope";
import type { RoleOperationGrant } from "../role/role-operation";
import type { User } from "../user/user";
import { clientOptions } from "./client-options";

const user: User = { id: "user", tenantId: "tenant", email: "user@example.com", role: null, createdAt: "date" };
const tenantOptions = [{ id: "tenant-client", name: "Tenant client" }];
const assignedOptions = [{ id: "assigned-client", name: "Assigned client" }];
type Case = {
  name: string;
  actor: User | null;
  operation: "organization-manage" | "user-manage";
  grants: RoleOperationGrant[];
  scopes: PermissionScope[];
  result: "tenant" | "assigned" | "none";
};
const cases: Case[] = [
  { name: "null actor", actor: null, operation: "user-manage", grants: [], scopes: [], result: "none" },
  { name: "no tenant", actor: { ...user, tenantId: null }, operation: "user-manage", grants: [], scopes: [], result: "none" },
  { name: "SuperAdmin", actor: { ...user, role: "SuperAdmin" }, operation: "user-manage", grants: [], scopes: [], result: "none" },
  { name: "Owner", actor: { ...user, role: "Owner" }, operation: "user-manage", grants: [], scopes: [], result: "tenant" },
  { name: "tenant grant", actor: user, operation: "user-manage", grants: [{ operation: "user-manage", visibility: "tenant" }], scopes: [], result: "tenant" },
  { name: "organization scope", actor: user, operation: "organization-manage", grants: [], scopes: ["organization"], result: "tenant" },
  { name: "organization without scope", actor: user, operation: "organization-manage", grants: [], scopes: [], result: "none" },
  {
    name: "viewable grant",
    actor: user,
    operation: "user-manage",
    grants: [{ operation: "user-manage", visibility: "viewable-organizations" }],
    scopes: [],
    result: "assigned",
  },
  { name: "user scope", actor: user, operation: "user-manage", grants: [], scopes: ["user-and-role"], result: "assigned" },
  { name: "no grant", actor: user, operation: "user-manage", grants: [], scopes: [], result: "none" },
  {
    name: "different operation",
    actor: user,
    operation: "user-manage",
    grants: [{ operation: "organization-manage", visibility: "tenant" }],
    scopes: [],
    result: "none",
  },
  {
    name: "different viewable operation",
    actor: user,
    operation: "user-manage",
    grants: [{ operation: "organization-manage", visibility: "viewable-organizations" }],
    scopes: [],
    result: "none",
  },
];

describe("clientOptions", () => {
  it.each(cases)("handles $name", async ({ actor, operation, grants, scopes, result }) => {
    const listByTenant = vi.fn(async () => tenantOptions);
    const listAssigned = vi.fn(async () => assignedOptions);
    const listOperationsForUser = vi.fn(async () => grants);
    const listScopesForUser = vi.fn(async () => scopes);
    const ports = { clients: { listByTenant, listAssigned }, roles: { listOperationsForUser, listScopesForUser } } as unknown as Parameters<
      typeof clientOptions
    >[0];
    expect(await clientOptions(ports, actor, operation)).toEqual(result === "tenant" ? tenantOptions : result === "assigned" ? assignedOptions : null);
    if (result === "tenant") expect(listByTenant).toHaveBeenCalledWith("tenant");
    else expect(listByTenant).not.toHaveBeenCalled();
    if (result === "assigned") expect(listAssigned).toHaveBeenCalledWith("tenant", "user");
    else expect(listAssigned).not.toHaveBeenCalled();
    if (actor?.tenantId && actor.role !== "Owner" && actor.role !== "SuperAdmin") expect(listOperationsForUser).toHaveBeenCalledWith("tenant", "user");
    else expect(listOperationsForUser).not.toHaveBeenCalled();
  });
});
