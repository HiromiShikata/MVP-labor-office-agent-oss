import type { Meta, StoryObj } from "@storybook/react-vite";
import { ClientDetailView } from "./ClientDetailView";

const meta = { title: "Pages/ClientDetailView", component: ClientDetailView } satisfies Meta<typeof ClientDetailView>;
export default meta;
const base = { tab: "overview" as const, onTabChange: () => undefined, onSave: async () => true };
const client = { id: "client", name: "架空商事株式会社", prefecture: "千葉県", municipality: "千葉市", industry: "情報通信業", employeeBand: "12人" };
const empty = { records: [], total: 0 };
export const Empty: StoryObj<typeof meta> = {
  args: { ...base, model: { client, employees: [], consultations: empty, procedures: empty, workRules: empty, grantCandidates: [] } },
};
export const Overview: StoryObj<typeof meta> = {
  args: {
    ...base,
    model: {
      client,
      employees: [],
      consultations: { records: [{ id: "consultation", subject: "月給者の残業単価", createdAt: "2027-01-09T01:00:00Z" }], total: 3 },
      procedures: { records: [{ id: "procedure", kind: "social_insurance_acquisition", dueOn: "2027-01-18" }], total: 3 },
      workRules: { records: [{ id: "rule", version: "1", effectiveOn: "2026-04-01", sourceName: "就業規則" }], total: 1 },
      grantCandidates: [],
    },
  },
};
