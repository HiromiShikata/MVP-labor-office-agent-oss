import type { Meta, StoryObj } from "@storybook/react-vite";
import { Card, CardContent, CardHeader, CardTitle } from "./card";

const meta = { component: Card, title: "UI/Card" } satisfies Meta<typeof Card>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {
  render: () => (
    <Card>
      <CardHeader>
        <CardTitle>カード</CardTitle>
      </CardHeader>
      <CardContent>内容</CardContent>
    </Card>
  ),
};
