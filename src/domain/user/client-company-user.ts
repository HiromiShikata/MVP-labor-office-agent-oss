export type ClientCompanyMembership = { kind: "department" | "client"; clientId: string | null };
export type ClientCompanyUserScope = { kind: "office" } | { kind: "client"; clientId: string | null };

export const resolveClientCompanyUserScope = (memberships: readonly ClientCompanyMembership[]): ClientCompanyUserScope => {
  const clientMemberships = memberships.filter((membership) => membership.kind === "client");
  if (clientMemberships.length === 0) return { kind: "office" };
  const hasDepartmentMembership = memberships.some((membership) => membership.kind === "department");
  const [onlyClientMembership] = clientMemberships;
  if (clientMemberships.length === 1 && onlyClientMembership !== undefined && !hasDepartmentMembership)
    return { kind: "client", clientId: onlyClientMembership.clientId };
  return { kind: "client", clientId: null };
};
