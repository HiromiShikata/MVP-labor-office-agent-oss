import type { Meta, StoryObj } from "@storybook/react-vite";
import { ConsultationListView } from "./ConsultationListView";

const meta = { component: ConsultationListView } satisfies Meta<typeof ConsultationListView>;
export default meta;
export const Records: StoryObj<typeof meta> = {
  args: {
    records: [
      {
        id: "consultation",
        clientId: "client",
        subject: "就業規則",
        question: "有給休暇について",
        status: "needs_review",
        createdAt: "2027-01-15T00:00:00Z",
        reasons: ["low_confidence"],
      },
    ],
    query: "",
    onQueryChange: () => undefined,
    offset: 0,
    limit: 50,
    total: 1,
    onOffsetChange: () => undefined,
  },
};
