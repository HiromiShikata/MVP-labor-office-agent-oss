import type { Meta, StoryObj } from "@storybook/react-vite";
import { UserIssueDialogView } from "./UserIssueDialogView";

const meta = { component: UserIssueDialogView, title: "Pages/ManageUsers/UserIssueDialogView" } satisfies Meta<typeof UserIssueDialogView>;
export default meta;
type Story = StoryObj<typeof meta>;
const handlers = {
  onNameChange: () => undefined,
  onEmailChange: () => undefined,
  onOrganizationChange: () => undefined,
  onRoleChange: () => undefined,
  onSubmit: () => undefined,
  onClose: () => undefined,
};
const roles = [{ id: "role-1", name: "職員", scopes: ["consultation"] }];
const organizations = [{ id: "org-1", kind: "department" as const, name: "総務", memberUserIds: [], viewerUserIds: [] }];
export const Default: Story = {
  args: { name: "", email: "", organizationId: null, roleId: null, roles, organizations, errorMessage: null, issued: null, ...handlers },
};
export const NoRoles: Story = {
  args: { name: "", email: "", organizationId: null, roleId: null, roles: [], organizations, errorMessage: null, issued: null, ...handlers },
};
export const Issued: Story = {
  args: {
    name: "",
    email: "",
    organizationId: null,
    roleId: null,
    roles,
    organizations,
    errorMessage: null,
    issued: { userId: "user-1", name: "架空太郎", email: "staff@example.com", initialPassword: "example-initial-password" },
    ...handlers,
  },
};
