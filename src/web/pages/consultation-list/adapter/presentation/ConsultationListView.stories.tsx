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
        subject: "在宅勤務の申請手続き",
        question: "申請に必要な書類について",
        status: "needs_review",
        createdAt: "2028-03-18T00:00:00Z",
        reasons: ["low_confidence"],
      },
    ],
    query: "",
    onQueryChange: () => undefined,
    offset: 0,
    limit: 50,
    total: 2,
    onOffsetChange: () => undefined,
  },
};
