import type { Meta, StoryObj } from "@storybook/react-vite";
import { RoleFormDialogView } from "./RoleFormDialogView";

const meta = { component: RoleFormDialogView, title: "Pages/ManageRoles/RoleFormDialogView" } satisfies Meta<typeof RoleFormDialogView>;
export default meta;
type Story = StoryObj<typeof meta>;
const handlers = { onNameChange: () => undefined, onVisibilityChange: () => undefined, onSubmit: () => undefined, onClose: () => undefined };
export const Create: Story = {
  args: { title: "ロールを作成", submitLabel: "作成", name: "", selection: {}, errorMessage: null, isSelectable: () => true, ...handlers },
};
export const EditWithLimitedActor: Story = {
  args: {
    title: "ロールを編集",
    submitLabel: "保存",
    name: "職員",
    selection: { "consultation-view": "viewable-organizations" },
    errorMessage: "自分が持たない操作や範囲は指定できません",
    isSelectable: (operation, visibility) => operation === "consultation-view" && visibility === "viewable-organizations",
    ...handlers,
  },
};
