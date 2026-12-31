import type { Meta, StoryObj } from "@storybook/react-vite";
import { RolesView } from "./RolesView";

const meta = { component: RolesView, title: "Pages/ManageRoles/RolesView" } satisfies Meta<typeof RolesView>;
export default meta;
type Story = StoryObj<typeof meta>;
const base = {
  loading: false,
  failed: false,
  canCreate: true,
  isEditable: () => true,
  onOpenCreate: () => undefined,
  onOpenEdit: () => undefined,
  onDelete: () => undefined,
  errorMessage: null,
};
export const Empty: Story = { args: { ...base, roles: [] } };
export const WithRoles: Story = {
  args: {
    ...base,
    roles: [{ id: "role-1", name: "職員", scopes: [], operations: [{ operation: "consultation-view", visibility: "viewable-organizations" }] }],
  },
};
export const ReadOnly: Story = {
  args: { ...base, canCreate: false, roles: [{ id: "role-1", name: "職員", scopes: ["consultation", "procedure"] }] },
};
