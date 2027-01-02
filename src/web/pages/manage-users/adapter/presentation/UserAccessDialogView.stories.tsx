import type { Meta, StoryObj } from "@storybook/react-vite";
import { UserAccessDialogView } from "./UserAccessDialogView";

const meta = { component: UserAccessDialogView, title: "Pages/ManageUsers/UserAccessDialogView" } satisfies Meta<typeof UserAccessDialogView>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {
  args: {
    userName: "架空太郎",
    roles: [{ id: "role-1", name: "職員", scopes: [] }],
    clients: [{ id: "client-1", name: "架空事務所株式会社" }],
    roleIds: ["role-1"],
    clientIds: [],
    errorMessage: null,
    isAssignable: () => true,
    onRoleToggle: () => undefined,
    onClientToggle: () => undefined,
    onSubmit: () => undefined,
    onClose: () => undefined,
  },
};
