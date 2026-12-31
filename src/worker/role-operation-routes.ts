import type { RoleOperation, RoleOperationVisibility } from "../domain/role/role-operation";

export type RoleOperationRouteRequirement = { operation: RoleOperation; visibility: RoleOperationVisibility };
const ROLE_OPERATION_ROUTE_TABLE: readonly {
  requirements: readonly RoleOperationRouteRequirement[];
  methods: readonly string[];
  matches: (path: string) => boolean;
}[] = [
  {
    requirements: [{ operation: "user-manage", visibility: "tenant" }],
    methods: ["POST"],
    matches: (path) => path === "/api/users/import",
  },
  {
    requirements: [{ operation: "organization-manage", visibility: "tenant" }],
    methods: ["POST"],
    matches: (path) => path === "/api/organizations/import",
  },
  {
    requirements: [{ operation: "client-and-employee-register", visibility: "tenant" }],
    methods: ["POST"],
    matches: (path) => path === "/api/clients/import",
  },
  {
    requirements: [
      { operation: "organization-manage", visibility: "viewable-organizations" },
      { operation: "user-manage", visibility: "viewable-organizations" },
    ],
    methods: ["PUT"],
    matches: (path) => /^\/api\/users\/[^/]+\/organization(s|-views)$/.test(path),
  },
  {
    requirements: [
      { operation: "role-manage", visibility: "viewable-organizations" },
      { operation: "user-manage", visibility: "tenant" },
    ],
    methods: ["GET"],
    matches: (path) => path === "/api/roles" || path.startsWith("/api/roles/"),
  },
  {
    requirements: [
      { operation: "organization-manage", visibility: "viewable-organizations" },
      { operation: "user-manage", visibility: "viewable-organizations" },
    ],
    methods: ["GET"],
    matches: (path) => path === "/api/organizations" || path.startsWith("/api/organizations/"),
  },
  {
    requirements: [
      { operation: "user-manage", visibility: "viewable-organizations" },
      { operation: "role-manage", visibility: "viewable-organizations" },
      { operation: "organization-manage", visibility: "viewable-organizations" },
    ],
    methods: ["GET"],
    matches: (path) => path === "/api/users",
  },
  {
    requirements: [{ operation: "client-and-employee-register", visibility: "viewable-organizations" }],
    methods: ["GET"],
    matches: (path) => path === "/api/clients" || path.startsWith("/api/clients/") || path === "/api/employees",
  },
  {
    requirements: [{ operation: "client-and-employee-register", visibility: "tenant" }],
    methods: ["POST"],
    matches: (path) => path === "/api/clients",
  },
  {
    requirements: [
      { operation: "consultation-view", visibility: "viewable-organizations" },
      { operation: "evidence-register", visibility: "viewable-organizations" },
    ],
    methods: ["GET"],
    matches: (path) => path === "/api/evidence" || path.startsWith("/api/evidence/"),
  },
  {
    requirements: [{ operation: "ai-usage-record-view", visibility: "viewable-organizations" }],
    methods: ["GET"],
    matches: (path) => path === "/api/agent-runs" || path.startsWith("/api/agent-runs/"),
  },
  {
    requirements: [{ operation: "subsidy-candidate-view-update", visibility: "viewable-organizations" }],
    methods: ["GET"],
    matches: (path) => path === "/api/grant-courses",
  },
  {
    requirements: [
      { operation: "procedure-draft-edit", visibility: "viewable-organizations" },
      { operation: "procedure-approve", visibility: "viewable-organizations" },
    ],
    methods: ["GET"],
    matches: (path) => path === "/api/procedures" || path.startsWith("/api/procedures/"),
  },
  {
    requirements: [
      { operation: "user-manage", visibility: "tenant" },
      { operation: "role-manage", visibility: "viewable-organizations" },
    ],
    methods: ["PUT"],
    matches: (path) => /^\/api\/users\/[^/]+\/roles$/.test(path),
  },
  {
    requirements: [{ operation: "role-manage", visibility: "viewable-organizations" }],
    methods: ["GET"],
    matches: (path) => path === "/api/roles" || path.startsWith("/api/roles/"),
  },
  {
    requirements: [{ operation: "role-manage", visibility: "tenant" }],
    methods: ["POST", "PUT", "DELETE"],
    matches: (path) => path === "/api/roles" || path.startsWith("/api/roles/"),
  },
  {
    requirements: [{ operation: "organization-manage", visibility: "viewable-organizations" }],
    methods: ["GET", "POST", "PUT", "DELETE"],
    matches: (path) => path === "/api/organizations" || path.startsWith("/api/organizations/") || /^\/api\/users\/[^/]+\/organization(s|-views)$/.test(path),
  },
  {
    requirements: [{ operation: "user-manage", visibility: "viewable-organizations" }],
    methods: ["GET", "POST", "PUT", "DELETE"],
    matches: (path) => path === "/api/users" || path.startsWith("/api/users/"),
  },
  {
    requirements: [{ operation: "consultation-view", visibility: "viewable-organizations" }],
    methods: ["GET"],
    matches: (path) => path === "/api/consultations" || path.startsWith("/api/consultations/"),
  },
  {
    requirements: [{ operation: "answer-approve-reply", visibility: "viewable-organizations" }],
    methods: ["POST"],
    matches: (path) => path.endsWith("/approve"),
  },
  {
    requirements: [{ operation: "answer-draft-edit", visibility: "viewable-organizations" }],
    methods: ["POST", "PUT", "PATCH"],
    matches: (path) => path === "/api/consultations" || path.startsWith("/api/consultations/"),
  },
  {
    requirements: [{ operation: "client-and-employee-register", visibility: "viewable-organizations" }],
    methods: ["POST", "PUT"],
    matches: (path) => path === "/api/consents" || path === "/api/employee-events",
  },
  {
    requirements: [{ operation: "procedure-approve", visibility: "viewable-organizations" }],
    methods: ["POST"],
    matches: (path) => path === "/api/procedures/bulk-approve",
  },
  {
    requirements: [{ operation: "procedure-draft-edit", visibility: "viewable-organizations" }],
    methods: ["GET", "POST", "PUT", "PATCH"],
    matches: (path) => path === "/api/procedures" || path.startsWith("/api/procedures/"),
  },
  {
    requirements: [{ operation: "subsidy-candidate-view-update", visibility: "viewable-organizations" }],
    methods: ["GET", "POST", "PUT", "PATCH"],
    matches: (path) => path.startsWith("/api/grant-candidates"),
  },
];
export const routeRequirements = (method: string, path: string): readonly RoleOperationRouteRequirement[] | null =>
  ROLE_OPERATION_ROUTE_TABLE.find((route) => route.methods.includes(method) && route.matches(path))?.requirements ?? null;
