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

describe("ProcedureDetailView resignation detail", () => {
  const model = {
    procedure: { id: "procedure", clientId: "client", kind: "social_insurance_loss", status: "drafted" },
    draft: {
      fields: { displayName: "山田太郎", applicableInsurance: "健康保険", leaveDate: "2026-09-30", lossDate: "2026-10-01" },
      missingRequiredFields: [],
    },
    deadlineOn: "2026-10-06",
    detail: {
      clientName: null,
      employee: { displayName: "山田太郎", ageYears: null, hiredOn: null, leaveDate: "2026-09-30" },
      filing: null,
      deadlineRule: "事実発生から5日以内",
      basis: [{ title: "健康保険法施行規則", locator: "第29条", body: "本文", sourceUrl: "https://laws.e-gov.go.jp/law/215M10000008036" }],
      questions: [],
    },
  } as never;

  const paragraphsWithText = (text: string) => screen.queryAllByText((_, element) => element?.tagName === "P" && element.textContent === text);

  it("labels the draft fields in Japanese and shows dates in the Japanese form", () => {
    render(<ProcedureDetailView model={model} onApprove={() => undefined} onSaveLeaveDate={() => undefined} />);
    expect(paragraphsWithText("氏名　山田太郎")).toHaveLength(1);
    expect(paragraphsWithText("加入保険　健康保険")).toHaveLength(1);
    expect(paragraphsWithText("資格喪失日　2026年10月1日")).toHaveLength(1);
    expect(screen.queryByText(/displayName|applicableInsurance|lossDate|leaveDate/)).toBeNull();
  });

  it("shows the resignation date as 退社日 with no hire date line", () => {
    render(<ProcedureDetailView model={model} onApprove={() => undefined} onSaveLeaveDate={() => undefined} />);
    expect(paragraphsWithText("退社日　2026年9月30日")).toHaveLength(1);
    expect(screen.queryByText(/入社日/)).toBeNull();
  });

  it("shows the deadline rule and the 健康保険法施行規則第29条 basis", () => {
    render(<ProcedureDetailView model={model} onApprove={() => undefined} onSaveLeaveDate={() => undefined} />);
    expect(screen.getByText("2026年10月6日")).toBeTruthy();
    expect(screen.getByText("事実発生から5日以内")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "[1] 健康保険法施行規則 第29条" })).toBeTruthy();
  });
});
