import type { Meta, StoryObj } from "@storybook/react-vite";
import { UsersView } from "./UsersView";

const meta = { component: UsersView, title: "Pages/ManageUsers/UsersView" } satisfies Meta<typeof UsersView>;
export default meta;
type Story = StoryObj<typeof meta>;
const users = [{ id: "user-1", name: "架空太郎", email: "owner@example.com", fixedRole: "Owner" as const, roleIds: [] }];
export const Default: Story = {
  args: {
    users,
    roles: [],
    organizations: [],
    loading: false,
    failed: false,
    onOpenIssue: () => undefined,
    onOpenUpload: () => undefined,
    onOpenAccess: () => undefined,
  },
};
export const Loading: Story = {
  args: {
    users: [],
    roles: [],
    organizations: [],
    loading: true,
    failed: false,
    onOpenIssue: () => undefined,
    onOpenUpload: () => undefined,
    onOpenAccess: () => undefined,
  },
};
