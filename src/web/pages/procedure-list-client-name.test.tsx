import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ProcedureListView } from "./procedure-list/adapter/presentation/ProcedureListView";

describe("ProcedureListView client-only record", () => {
  it("shows the client name at narrow width without ids in checkbox names", () => {
    render(
      <ProcedureListView
        records={[
          {
            id: "record-id-7f3a",
            clientId: "client-id-91bc",
            employeeId: "employee-id-42de",
            clientName: "架空事務所株式会社",
            dueOn: "2027-02-10",
            kind: "employment_insurance_acquisition",
            status: "drafted",
            eventDate: "2027-01-15",
            createdAt: "2027-01-15",
          },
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
        total={1}
        onOffsetChange={() => undefined}
      />,
    );
    const visible = screen.queryAllByText("架空事務所株式会社", { exact: false }).filter((element) => element.closest(".hidden") === null);
    expect(visible.length).toBeGreaterThan(0);
    expect(screen.queryAllByRole("checkbox", { hidden: true }).length).toBeGreaterThan(0);
    expect(
      screen.queryAllByRole("checkbox", {
        hidden: true,
        name: (name) => name.includes("record-id-7f3a") || name.includes("employee-id-42de"),
      }),
    ).toEqual([]);
  });
});
