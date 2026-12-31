import { describe, expect, it } from "vitest";
import { isClientCompanyUserRouteAllowed } from "./client-company-user-routes";

const cases: Array<{ route: string; allowed: boolean }> = [
  { route: "POST /api/consultations", allowed: true },
  { route: "GET /api/consultations", allowed: true },
  { route: "GET /api/consultations/consultation-1", allowed: true },
  { route: "POST /api/employee-events", allowed: true },
  { route: "POST /api/consents", allowed: true },
  { route: "GET /api/procedures", allowed: true },
  { route: "GET /api/procedures/procedure-1", allowed: true },
  { route: "POST /api/procedures/procedure-1/answer", allowed: true },
  { route: "GET /api/employees", allowed: true },
  { route: "GET /api/consents", allowed: true },
  { route: "POST /api/consents", allowed: true },
  { route: "POST /api/consultations/consultation-1/review-request", allowed: true },
  { route: "POST /api/procedures/procedure-1/answer", allowed: true },

  { route: "POST /api/consultations/consultation-1/approve", allowed: false },
  { route: "GET /api/consultations/consultation-1/approve", allowed: false },
  { route: "DELETE /api/consultations/consultation-1", allowed: false },
  { route: "GET /api/consultations/consultation-1/extra", allowed: false },
  { route: "POST /api/procedures/bulk-approve", allowed: false },
  { route: "PUT /api/procedures/procedure-1", allowed: false },
  { route: "PATCH /api/procedures/procedure-1", allowed: false },
  { route: "DELETE /api/procedures/procedure-1", allowed: false },
  { route: "POST /api/procedures", allowed: false },
  { route: "GET /api/employee-events", allowed: false },
  { route: "POST /api/employees", allowed: false },
  { route: "GET /api/employees/employee-1", allowed: false },
  { route: "POST /api/clients/import", allowed: false },
  { route: "POST /api/organizations/import", allowed: false },
  { route: "POST /api/users/import", allowed: false },
  { route: "GET /api/roles", allowed: false },
  { route: "POST /api/roles", allowed: false },
  { route: "GET /api/roles/role-1", allowed: false },
  { route: "PUT /api/roles/role-1", allowed: false },
  { route: "DELETE /api/roles/role-1", allowed: false },
  { route: "PUT /api/users/user-1/roles", allowed: false },
  { route: "GET /api/users", allowed: false },
  { route: "POST /api/users", allowed: false },
  { route: "GET /api/users/user-1", allowed: false },
  { route: "POST /api/users/user-1", allowed: false },
  { route: "GET /api/organizations", allowed: false },
  { route: "POST /api/organizations", allowed: false },
  { route: "GET /api/organizations/organization-1", allowed: false },
  { route: "POST /api/organizations/organization-1", allowed: false },
  { route: "PUT /api/users/user-1/organizations", allowed: false },
  { route: "GET /api/tenant/settings", allowed: false },
  { route: "PUT /api/tenant/settings", allowed: false },
  { route: "GET /api/audit-events", allowed: false },
  { route: "GET /api/grant-candidates", allowed: false },
  { route: "POST /api/grant-candidates", allowed: false },
  { route: "POST /api/grant-candidates/generate", allowed: false },
  { route: "POST /api/tenants", allowed: false },
  { route: "GET /api/tenants", allowed: false },
  { route: "POST /api/eval/judge", allowed: false },
  { route: "GET /api/unknown-route", allowed: false },
];

describe("isClientCompanyUserRouteAllowed", () => {
  it("allows only the client-company routes and refuses every other method and path", () => {
    const actual = cases.map((testCase) => {
      const [method, path] = testCase.route.split(" ");
      return { route: testCase.route, allowed: isClientCompanyUserRouteAllowed(method, path) };
    });
    expect(actual).toEqual(cases);
  });
});
