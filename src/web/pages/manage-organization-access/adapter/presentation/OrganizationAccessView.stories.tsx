import type { Meta, StoryObj } from "@storybook/react-vite";
import { OrganizationAccessView } from "./OrganizationAccessView";

const meta = { component: OrganizationAccessView, title: "Pages/ManageOrganizationAccess/OrganizationAccessView" } satisfies Meta<
  typeof OrganizationAccessView
>;
export default meta;
type Story = StoryObj<typeof meta>;
const users = [{ id: "user-1", name: "架空太郎", email: "owner@example.com" }];
const addable = [{ id: "org-2", kind: "client" as const, name: "株式会社A", clientId: "client-a", memberUserIds: [], viewerUserIds: [] }];
const handlers = {
  onSelectUser: () => undefined,
  onAddingOrganizationChange: () => undefined,
  onAddOrganization: () => undefined,
  onRemoveOrganization: () => undefined,
};
export const NoUserSelected: Story = {
  args: {
    users,
    selectedUserId: null,
    viewableOrganizations: [],
    addableOrganizations: addable,
    affiliationNames: [],
    addingOrganizationId: null,
    loading: false,
    failed: false,
    ...handlers,
  },
};
export const UserSelected: Story = {
  args: {
    users,
    selectedUserId: "user-1",
    viewableOrganizations: [{ id: "org-1", kind: "department", name: "総務", clientId: null, memberUserIds: ["user-1"], viewerUserIds: ["user-1"] }],
    addableOrganizations: addable,
    affiliationNames: ["総務"],
    addingOrganizationId: "org-2",
    loading: false,
    failed: false,
    ...handlers,
  },
};
