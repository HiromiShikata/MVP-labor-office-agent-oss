import type { Meta, StoryObj } from "@storybook/react-vite";
import { ForbiddenPage } from "./shared-forbidden";

const meta = { component: ForbiddenPage, title: "Pages/Shared/ForbiddenPage" } satisfies Meta<typeof ForbiddenPage>;
export default meta;
export const Default: StoryObj<typeof meta> = {};
