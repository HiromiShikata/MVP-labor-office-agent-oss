import type { Meta, StoryObj } from "@storybook/react-vite";
import { PortalEmployeeForm, PortalEmployeeRetirementForm, PortalEmployeeView } from "./PortalEmployeeView";

const meta = { title: "Portal/EmployeeView", component: PortalEmployeeView } satisfies Meta<typeof PortalEmployeeView>;
export default meta;

const records = [
  { id: "employee-1", displayName: "架空 花子", hiredOn: "2028-03-14", leftOn: null, employmentType: "正社員" },
  { id: "employee-2", displayName: "架空 次郎", hiredOn: "2026-09-22", leftOn: null, employmentType: "パート" },
];

export const Empty: StoryObj<typeof meta> = { args: { records: [], offset: 0, total: 0, onOffsetChange: () => {} } };
export const Listed: StoryObj<typeof meta> = { args: { records, offset: 0, total: records.length, onOffsetChange: () => {} } };
export const Joining: StoryObj<typeof meta> = {
  args: { ...Empty.args },
  render: () => <PortalEmployeeForm onSubmit={() => {}} onCancel={() => {}} consentField={null} />,
};
export const JoiningWhileLoading: StoryObj<typeof meta> = {
  args: { ...Empty.args },
  render: () => <PortalEmployeeForm onSubmit={() => {}} onCancel={() => {}} consentField={null} disabled />,
};
export const Retiring: StoryObj<typeof meta> = {
  args: { ...Empty.args },
  render: () => <PortalEmployeeRetirementForm employees={records} onSubmit={() => {}} onCancel={() => {}} consentField={null} />,
};
