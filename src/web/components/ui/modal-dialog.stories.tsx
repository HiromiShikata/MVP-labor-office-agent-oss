import type { Meta, StoryObj } from "@storybook/react-vite";
import { ModalDialog } from "./modal-dialog";

const meta = { component: ModalDialog, title: "UI/ModalDialog" } satisfies Meta<typeof ModalDialog>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {
  args: {
    title: "テナントを登録",
    onClose: () => undefined,
    children: <p>本文</p>,
  },
};
