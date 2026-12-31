import { describe, expect, it } from "vitest";
import { adminCollections, portalItems } from "./navigation";

describe("navigation collections", () => {
  it("provides the approved admin collections in order", () => {
    expect(adminCollections).toEqual([
      { key: "consultations", label: "相談", path: "/admin/consultations" },
      { key: "procedures", label: "手続き", path: "/admin/procedures" },
      { key: "clients", label: "顧問先", path: "/admin/clients" },
      { key: "subsidies", label: "助成金候補", path: "/admin/subsidies" },
      { key: "evidence", label: "根拠", path: "/admin/evidence" },
    ]);
  });

  it("provides the approved portal items in order", () => {
    expect(portalItems).toEqual([
      { key: "consultations", label: "相談", path: "/portal/consultations" },
      { key: "employees", label: "従業員", path: "/portal/employees" },
      { key: "procedures", label: "手続き", path: "/portal/procedures" },
    ]);
  });
});
