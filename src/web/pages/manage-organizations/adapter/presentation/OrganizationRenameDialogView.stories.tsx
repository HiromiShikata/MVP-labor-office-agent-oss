import type { Meta, StoryObj } from "@storybook/react-vite";
import { OrganizationRenameDialogView } from "./OrganizationRenameDialogView";

const meta = {
  title: "Manage Organizations/OrganizationRenameDialogView",
  component: OrganizationRenameDialogView,
  args: { name: "社会保険手続き部", errorMessage: null, onNameChange: () => undefined, onSubmit: () => undefined, onClose: () => undefined },
} satisfies Meta<typeof OrganizationRenameDialogView>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Editing: Story = {};
