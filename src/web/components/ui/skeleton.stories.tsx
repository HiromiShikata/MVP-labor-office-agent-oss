import type { Meta, StoryObj } from "@storybook/react-vite";
import { Skeleton } from "./skeleton";

const meta = { component: Skeleton, title: "UI/Skeleton" } satisfies Meta<typeof Skeleton>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = { render: () => <Skeleton className="h-4 w-32" /> };
