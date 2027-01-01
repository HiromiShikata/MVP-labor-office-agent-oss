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
      consultations: { records: [{ id: "consultation", subject: "在宅勤務の申請手続き", createdAt: "2028-03-18T01:00:00Z" }], total: 4 },
      procedures: { records: [{ id: "procedure", kind: "social_insurance_acquisition", dueOn: "2028-03-19" }], total: 4 },
      workRules: { records: [{ id: "rule", version: "2", effectiveOn: "2027-10-01", sourceName: "就業規則" }], total: 2 },
      grantCandidates: [],
    },
  },
};
