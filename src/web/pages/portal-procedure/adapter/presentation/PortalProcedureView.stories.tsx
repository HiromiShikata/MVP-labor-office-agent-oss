import type { Meta, StoryObj } from "@storybook/react-vite";
import { PortalProcedureView } from "./PortalProcedureView";

const meta = { title: "Portal/ProcedureView", component: PortalProcedureView } satisfies Meta<typeof PortalProcedureView>;
export default meta;

const handlers = { query: "", onQueryChange: () => {}, offset: 0, onOffsetChange: () => {} };

export const Empty: StoryObj<typeof meta> = { args: { ...handlers, records: [], total: 0 } };
export const Listed: StoryObj<typeof meta> = {
  args: {
    ...handlers,
    records: [{ id: "procedure-1", kind: "social_insurance_acquisition", status: "collecting_info", employeeName: "佐倉 みのり" }],
    total: 1,
  },
};
