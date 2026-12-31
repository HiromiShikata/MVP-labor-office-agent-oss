import type { Meta, StoryObj } from "@storybook/react-vite";
import { PortalStatusBadgeView } from "./PortalStatusBadgeView";

const meta = { title: "Portal/StatusBadgeView", component: PortalStatusBadgeView } satisfies Meta<typeof PortalStatusBadgeView>;
export default meta;

export const InformationWaiting: StoryObj<typeof meta> = {
  args: { tone: "warning", label: "情報待ち" },
};

export const Answered: StoryObj<typeof meta> = {
  args: { tone: "success", label: "回答済み" },
};

export const AiCompleted: StoryObj<typeof meta> = {
  args: { tone: "info", label: "AI が作成済み" },
};
