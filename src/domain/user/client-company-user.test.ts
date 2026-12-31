import { describe, expect, it } from "vitest";
import { type ClientCompanyMembership, type ClientCompanyUserScope, resolveClientCompanyUserScope } from "./client-company-user";

const department: ClientCompanyMembership = { kind: "department", clientId: null };
const clientC1: ClientCompanyMembership = { kind: "client", clientId: "C1" };
const clientC2: ClientCompanyMembership = { kind: "client", clientId: "C2" };

const cases: Array<{ name: string; memberships: ClientCompanyMembership[]; expected: ClientCompanyUserScope }> = [
  { name: "no memberships", memberships: [], expected: { kind: "office" } },
  { name: "only one department membership", memberships: [department], expected: { kind: "office" } },
  { name: "only two department memberships", memberships: [department, department], expected: { kind: "office" } },
  { name: "exactly one client membership", memberships: [clientC1], expected: { kind: "client", clientId: "C1" } },
  { name: "one client membership plus a department membership", memberships: [clientC1, department], expected: { kind: "client", clientId: null } },
  { name: "a department membership plus one client membership", memberships: [department, clientC1], expected: { kind: "client", clientId: null } },
  { name: "two client memberships", memberships: [clientC1, clientC2], expected: { kind: "client", clientId: null } },
];

describe("resolveClientCompanyUserScope", () => {
  it("resolves the scope of a client-company user from its memberships", () => {
    expect(cases.map((testCase) => ({ name: testCase.name, scope: resolveClientCompanyUserScope(testCase.memberships) }))).toEqual(
      cases.map((testCase) => ({ name: testCase.name, scope: testCase.expected })),
    );
  });
});
