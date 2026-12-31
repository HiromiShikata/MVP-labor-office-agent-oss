import type { Meta, StoryObj } from "@storybook/react-vite";
import { OrganizationGrantSectionView } from "./OrganizationGrantSectionView";

const meta = { component: OrganizationGrantSectionView, title: "Pages/ManageOrganizationAccess/OrganizationGrantSectionView" } satisfies Meta<
  typeof OrganizationGrantSectionView
>;
export default meta;
type Story = StoryObj<typeof meta>;
const organization = { id: "organization-1", kind: "department" as const, name: "架空事務所株式会社", clientId: null, memberUserIds: [], viewerUserIds: [] };
const handlers = { onAddingOrganizationChange: () => undefined, onAdd: () => undefined, onRemove: () => undefined };
const labels = { title: "所属する組織", selectId: "membership", selectLabel: "組織", addLabel: "所属に追加", removeLabel: "外す" };
export const Granted: Story = { args: { ...labels, ...handlers, granted: [organization], addable: [], addingOrganizationId: null } };
export const Empty: Story = { args: { ...labels, ...handlers, granted: [], addable: [organization], addingOrganizationId: null } };
