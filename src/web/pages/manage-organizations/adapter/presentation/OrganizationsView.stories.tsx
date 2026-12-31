import type { Meta, StoryObj } from "@storybook/react-vite";
import { OrganizationsView } from "./OrganizationsView";

const meta = { component: OrganizationsView, title: "Pages/ManageOrganizations/OrganizationsView" } satisfies Meta<typeof OrganizationsView>;
export default meta;
type Story = StoryObj<typeof meta>;
const organizations = [{ id: "org-1", kind: "department" as const, name: "総務", clientId: null, memberUserIds: ["user-1"], viewerUserIds: [] }];
export const Affiliation: Story = {
  args: { group: "affiliation", organizations, loading: false, failed: false, onOpenCreate: () => undefined, onOpenUpload: () => undefined },
};
export const Client: Story = {
  args: { group: "client", organizations: [], loading: false, failed: false, onOpenCreate: () => undefined, onOpenUpload: () => undefined },
};
