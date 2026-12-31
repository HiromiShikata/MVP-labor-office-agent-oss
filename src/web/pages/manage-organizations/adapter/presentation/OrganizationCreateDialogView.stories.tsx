import type { Meta, StoryObj } from "@storybook/react-vite";
import { OrganizationCreateDialogView } from "./OrganizationCreateDialogView";

const meta = { component: OrganizationCreateDialogView, title: "Pages/ManageOrganizations/OrganizationCreateDialogView" } satisfies Meta<
  typeof OrganizationCreateDialogView
>;
export default meta;
type Story = StoryObj<typeof meta>;
const handlers = { onDepartmentNameChange: () => undefined, onClientChange: () => undefined, onSubmit: () => undefined, onClose: () => undefined };
export const Department: Story = { args: { group: "affiliation", departmentName: "", clientId: null, clients: [], errorMessage: null, ...handlers } };
export const Client: Story = {
  args: { group: "client", departmentName: "", clientId: null, clients: [{ id: "client-b", name: "株式会社B" }], errorMessage: null, ...handlers },
};
