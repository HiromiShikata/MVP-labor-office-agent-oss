import type { Meta, StoryObj } from "@storybook/react-vite";
import { PortalConsultationView } from "./PortalConsultationView";

const meta = { title: "Portal/ConsultationView", component: PortalConsultationView } satisfies Meta<typeof PortalConsultationView>;
export default meta;
export const Empty: StoryObj<typeof meta> = {
  args: { records: [], query: "", onQueryChange: () => {}, offset: 0, total: 0, onOffsetChange: () => {}, onReviewRequest: () => {} },
};
