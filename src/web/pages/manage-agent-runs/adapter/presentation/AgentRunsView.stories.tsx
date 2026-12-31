import type { Meta, StoryObj } from "@storybook/react-vite";
import { AgentRunsView } from "./AgentRunsView";

const meta = {
  title: "Manage AgentRuns/AgentRunsView",
  component: AgentRunsView,
  args: { offset: 0, limit: 20, total: 1, onOffsetChange: () => undefined },
} satisfies Meta<typeof AgentRunsView>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Listed: Story = {
  args: {
    records: [
      {
        id: "run-1",
        consultationId: "consultation-1",
        procedureCaseId: null,
        task: "consultation_answer",
        model: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
        confidence: 0.72,
        decision: "needs_review",
        createdAt: "2026-12-29T01:00:00.000Z",
      },
    ],
  },
};
export const Empty: Story = { args: { records: [], total: 0 } };
