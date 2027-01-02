import type { Meta, StoryObj } from "@storybook/react-vite";
import { TenantCreateDialogView } from "./TenantCreateDialogView";

const meta = { component: TenantCreateDialogView, title: "Pages/ManageTenants/TenantCreateDialogView" } satisfies Meta<typeof TenantCreateDialogView>;
export default meta;
type Story = StoryObj<typeof meta>;
const handlers = {
  onNameChange: () => undefined,
  onOwnerNameChange: () => undefined,
  onOwnerEmailChange: () => undefined,
  onSubmit: () => undefined,
  onClose: () => undefined,
};
export const Default: Story = { args: { name: "", ownerName: "", ownerEmail: "", errorMessage: null, created: null, ...handlers } };
export const Invalid: Story = { args: { name: "", ownerName: "", ownerEmail: "", errorMessage: "事務所名を入力してください", created: null, ...handlers } };
export const Created: Story = {
  args: {
    name: "",
    ownerName: "架空太郎",
    ownerEmail: "",
    errorMessage: null,
    created: {
      tenant: { id: "tenant-1", name: "架空事務所株式会社", ownerName: "架空太郎", ownerEmail: "owner@example.com", createdAt: "2026-12-26T00:00:00Z" },
      initialPassword: "example-initial-password",
    },
    ...handlers,
  },
};
