import type { Meta, StoryObj } from "@storybook/react-vite";
import { TenantOwnerDialogView } from "./TenantOwnerDialogView";

const meta = {
  title: "Manage Tenants/TenantOwnerDialogView",
  component: TenantOwnerDialogView,
  args: {
    tenantName: "架空事務所株式会社",
    ownerName: "架空太郎",
    ownerEmail: "owner@example.com",
    errorMessage: null,
    replaced: null,
    onOwnerNameChange: () => undefined,
    onOwnerEmailChange: () => undefined,
    onSubmit: () => undefined,
    onClose: () => undefined,
  },
} satisfies Meta<typeof TenantOwnerDialogView>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Editing: Story = {};
