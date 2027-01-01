import type { Meta, StoryObj } from "@storybook/react-vite";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./tabs";

const meta = { component: Tabs, title: "UI/Tabs" } satisfies Meta<typeof Tabs>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {
  render: () => (
    <Tabs>
      <TabsList>
        <TabsTrigger>概要</TabsTrigger>
      </TabsList>
      <TabsContent>内容</TabsContent>
    </Tabs>
  ),
};
