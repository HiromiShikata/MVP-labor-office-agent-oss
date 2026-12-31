import type { Meta, StoryObj } from "@storybook/react-vite";
import { PortalEmployeeForm, PortalEmployeeRetirementForm, PortalEmployeeView } from "./PortalEmployeeView";

const meta = { title: "Portal/EmployeeView", component: PortalEmployeeView } satisfies Meta<typeof PortalEmployeeView>;
export default meta;

const records = [
  { id: "employee-1", displayName: "佐倉 みのり", hiredOn: "2027-01-13", leftOn: null, employmentType: "正社員" },
  { id: "employee-2", displayName: "山岸 佳奈", hiredOn: "2025-06-16", leftOn: null, employmentType: "パート" },
];

export const Empty: StoryObj<typeof meta> = { args: { records: [], offset: 0, total: 0, onOffsetChange: () => {} } };
export const Listed: StoryObj<typeof meta> = { args: { records, offset: 0, total: records.length, onOffsetChange: () => {} } };
export const Joining: StoryObj<typeof meta> = {
  args: { ...Empty.args },
  render: () => <PortalEmployeeForm onSubmit={() => {}} onCancel={() => {}} consentField={null} />,
};
export const Retiring: StoryObj<typeof meta> = {
  args: { ...Empty.args },
  render: () => <PortalEmployeeRetirementForm employees={records} onSubmit={() => {}} onCancel={() => {}} consentField={null} />,
};
