import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ClientDetailView } from "./ClientDetailView";

const model = {
  client: { id: "client", name: "Alpha Foods", prefecture: "東京都", municipality: "港区", industry: "製造業", employeeBand: "11-30" },
  employees: [{ id: "employee", clientId: "client", displayName: "山田 太郎", hiredOn: "2026-01-01", leftOn: null, employmentType: null }],
  consultations: { records: [], total: 0 },
  procedures: { records: [], total: 0 },
  workRules: { records: [], total: 0 },
  grantCandidates: [],
};

describe("ClientDetailView", () => {
  it("renders grant candidate rows and closes editing from cancel", () => {
    render(
      <ClientDetailView
        model={{
          ...model,
          grantCandidates: [{ id: "grant", courseName: "助成金", unconfirmedRequirementCount: 2 }],
        }}
        tab="grants"
        onTabChange={() => undefined}
        onSave={async () => true}
      />,
    );
    expect(screen.getAllByText("助成金").length).toBeGreaterThan(1);
    expect(screen.getByRole("cell", { name: "2" })).toBeTruthy();
    cleanup();
    render(<ClientDetailView model={model} tab="overview" onTabChange={() => undefined} onSave={async () => true} />);
    fireEvent.click(screen.getByRole("button", { name: "編集" }));
    fireEvent.click(screen.getByRole("button", { name: "キャンセル" }));
    expect(screen.queryByRole("button", { name: "保存" })).toBeNull();
  });
  it("uses a semibold title, the default tab strip, and medium table headers", () => {
    render(<ClientDetailView model={model} tab="overview" onTabChange={() => undefined} onSave={async () => true} />);
    expect(screen.getByRole("heading", { level: 1 }).className).toContain("font-semibold");
    const tabList = screen.getByRole("tablist");
    expect(tabList.className).not.toContain("bg-slate-100");
    expect(tabList.className).not.toContain("p-0.5");
    expect(tabList.className).not.toContain("border");

    render(<ClientDetailView model={{ ...model, employees: model.employees }} tab="employees" onTabChange={() => undefined} onSave={async () => true} />);
    for (const header of screen.getAllByRole("columnheader")) expect(header.className).toContain("font-medium");
  });
});
