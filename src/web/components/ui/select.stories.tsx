import type { Meta, StoryObj } from "@storybook/react-vite";
import { Select } from "./select";

const meta = { component: Select, title: "UI/Select" } satisfies Meta<typeof Select>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {
  render: () => (
    <Select defaultValue="one">
      <option value="one">選択肢</option>
    </Select>
  ),
};
