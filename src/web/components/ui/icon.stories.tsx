import type { Meta, StoryObj } from "@storybook/react-vite";
import { Icon } from "./icon";

const meta: Meta<typeof Icon> = { title: "UI/Icon", component: Icon };
export default meta;
export const Consultations: StoryObj<typeof Icon> = { args: { name: "consultations" } };
export const Pending: StoryObj<typeof Icon> = { args: { name: "pending" } };
