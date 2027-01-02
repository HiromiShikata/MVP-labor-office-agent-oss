import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ProcedureListView } from "./procedure-list/adapter/presentation/ProcedureListView";

const record = (id: string, employeeId: string, employeeName: string | undefined) => ({
  id,
  clientId: "client-id-91bc",
  employeeId,
  employeeName,
  clientName: "架空事務所株式会社",
  dueOn: "2027-02-10",
  kind: "employment_insurance_acquisition",
  status: "drafted",
  eventDate: "2027-01-15",
  createdAt: "2027-01-15",
});

describe("ProcedureListView employee name at phone width", () => {
  it("shows the employee name with the client name in the procedure cell without ids", () => {
    render(
      <ProcedureListView
        records={[
          record("record-id-1", "employee-id-1", "山田太郎"),
          record("record-id-2", "employee-id-2", "佐藤花子"),
          record("record-id-3", "employee-id-3", ""),
          record("record-id-4", "employee-id-4", undefined),
        ]}
        loaded
        selectedIds={[]}
        onToggle={() => undefined}
        onApprove={() => undefined}
        canApprove
        kind=""
        status=""
        dueWithin=""
        onFilterChange={() => undefined}
        offset={0}
        limit={50}
        total={4}
        onOffsetChange={() => undefined}
      />,
    );
    const phoneTexts = screen.getAllByTestId("row").map((row) => {
      const cell = within(row).getByRole("link").closest("td")?.cloneNode(true) as HTMLElement;
      cell.querySelectorAll(".hidden, .sr-only").forEach((element) => {
        element.remove();
      });
      return cell.textContent ?? "";
    });
    expect(phoneTexts.filter((text) => text.includes("-id-"))).toEqual([]);
    expect(phoneTexts[0]).toContain("架空事務所株式会社");
    expect(phoneTexts[0]).toContain("山田太郎");
    expect(phoneTexts[1]).toContain("佐藤花子");
  });
});
