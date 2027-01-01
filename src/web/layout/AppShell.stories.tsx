import type { Meta, StoryObj } from "@storybook/react-vite";
import { AppShell } from "./AppShell";

const meta = { component: AppShell } satisfies Meta<typeof AppShell>;
export default meta;
export const Default: StoryObj<typeof meta> = { args: { children: <div>相談</div> } };
