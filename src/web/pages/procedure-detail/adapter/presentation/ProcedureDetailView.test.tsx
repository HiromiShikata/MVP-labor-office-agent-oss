import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ProcedureListView } from "../../../procedure-list/adapter/presentation/ProcedureListView";
import { ProcedureDetailView } from "./ProcedureDetailView";

const statusCases = [
  { status: "drafted", label: "AI が作成済み", background: "bg-[var(--color-info-background)]", text: "text-[var(--color-info)]" },
  { status: "submission_waiting", label: "承認済み・送信待ち", background: "bg-[var(--color-success-background)]", text: "text-[var(--color-success)]" },
  { status: "collecting_info", label: "情報待ち", background: "bg-[var(--color-warning-background)]", text: "text-[var(--color-warning)]" },
] as const;

function createModel(status: (typeof statusCases)[number]["status"]) {
  return {
    procedure: { id: "procedure", clientId: "client", kind: "social_insurance_acquisition", status },
    draft: { fields: {}, missingRequiredFields: [] },
    deadlineOn: null,
    detail: { clientName: null, employee: null, filing: null, deadlineRule: null, basis: [], questions: [] },
  } as never;
}

describe("ProcedureDetailView", () => {
  it.each(statusCases)("uses the same $status icon and styling as the procedure list", ({ status, label, background, text }) => {
    const list = render(
      <ProcedureListView
        records={[{ id: "procedure", clientId: "client", kind: "social_insurance_acquisition", status, employeeName: "", dueOn: null }] as never}
        loaded
        selectedIds={[]}
        onToggle={() => undefined}
        onApprove={() => undefined}
        kind=""
        status=""
        dueWithin=""
        onFilterChange={() => undefined}
        offset={0}
        limit={50}
        total={1}
        onOffsetChange={() => undefined}
      />,
    );
    const listBadge = screen
      .getAllByText(label)
      .map((element) => element.closest("span"))
      .find((element) => element?.className.includes(background));
    expect(listBadge).toBeTruthy();
    const listIconPath = listBadge?.querySelector("path")?.getAttribute("d");
    list.unmount();
    render(<ProcedureDetailView model={createModel(status)} onApprove={() => undefined} />);
    expect(screen.getByRole("heading", { level: 1 }).className).toContain("font-semibold");
    const badge = screen.getByText(label).closest("span");
    expect(badge?.className).toContain("border-[var(--color-border)]");
    expect(badge?.className).toContain(background);
    expect(badge?.className).toContain(text);
    expect(badge?.className).toContain("font-medium");
    expect(badge?.querySelector("path")?.getAttribute("d")).toBe(listIconPath);
  });
});

describe("ProcedureDetailView resignation draft", () => {
  const lossModel = {
    procedure: { id: "procedure", clientId: "client", kind: "social_insurance_loss", status: "drafted" },
    draft: {
      fields: { displayName: "山田太郎", applicableInsurance: "健康保険", leaveDate: "2026-09-30", lossDate: "2026-10-01" },
      missingRequiredFields: [],
    },
    deadlineOn: "2026-10-06",
    detail: { clientName: null, employee: null, filing: null, deadlineRule: null, basis: [], questions: [] },
  } as never;

  it("shows the resignation date in an editable field and saves the changed date", async () => {
    const saved: string[] = [];
    render(<ProcedureDetailView model={lossModel} onApprove={() => undefined} onSaveLeaveDate={(leaveDate) => saved.push(leaveDate)} />);
    const field = screen.getByLabelText("退社日") as HTMLInputElement;
    expect(field.value).toBe("2026-09-30");
    fireEvent.change(field, { target: { value: "2026-10-31" } });
    fireEvent.click(screen.getByRole("button", { name: "保存" }));
    expect(saved).toEqual(["2026-10-31"]);
  });
});
