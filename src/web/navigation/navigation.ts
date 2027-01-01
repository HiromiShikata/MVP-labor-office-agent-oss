export const adminCollections = [
  { key: "consultations", label: "相談", path: "/admin/consultations" },
  { key: "procedures", label: "手続き", path: "/admin/procedures" },
  { key: "clients", label: "顧問先", path: "/admin/clients" },
  { key: "subsidies", label: "助成金候補", path: "/admin/subsidies" },
  { key: "evidence", label: "根拠", path: "/admin/evidence" },
] as const;

export const ownerAdminCollections = [
  { key: "audit-log", label: "監査ログ", path: "/admin/audit-log" },
  { key: "export", label: "エクスポート", path: "/admin/export" },
] as const;

export const portalItems = [
  { key: "consultations", label: "相談", path: "/portal/consultations" },
  { key: "employees", label: "従業員", path: "/portal/employees" },
  { key: "procedures", label: "手続き", path: "/portal/procedures" },
] as const;
