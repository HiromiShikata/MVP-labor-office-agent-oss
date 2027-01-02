import type { Meta, StoryObj } from "@storybook/react-vite";
import { ProcedureListView } from "./ProcedureListView";

const meta = { component: ProcedureListView } satisfies Meta<typeof ProcedureListView>;
export default meta;
export const Records: StoryObj<typeof meta> = {
  args: {
    records: [
      {
        id: "procedure",
        clientId: "client",
        employeeId: "employee",
        employeeName: "架空 太郎",
        clientName: "架空商事株式会社",
        dueOn: "2028-04-08",
        kind: "employment_insurance_acquisition",
        status: "drafted",
        eventDate: "2028-03-18",
        createdAt: "2028-03-18",
      },
    ],
    loaded: true,
    selectedIds: [],
    onToggle: () => undefined,
    onApprove: () => undefined,
    kind: "",
    status: "",
    dueWithin: "",
    onFilterChange: () => undefined,
    offset: 0,
    limit: 50,
    total: 2,
    onOffsetChange: () => undefined,
  },
};
export const WithoutApproval: StoryObj<typeof meta> = { args: { ...Records.args, canApprove: false } };
