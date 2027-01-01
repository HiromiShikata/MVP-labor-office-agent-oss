import type { Meta, StoryObj } from "@storybook/react-vite";
import { GrantCandidateListView } from "./GrantCandidateListView";

const meta = { title: "Pages/GrantCandidateListView", component: GrantCandidateListView } satisfies Meta<typeof GrantCandidateListView>;
export default meta;
export const Empty: StoryObj<typeof meta> = { args: { records: [], courses: [], onGenerate: () => undefined, showGenerateButton: true } };
export const Candidates: StoryObj<typeof meta> = {
  args: {
    records: [
      {
        id: "candidate",
        clientId: "client",
        clientName: "架空商事株式会社",
        courseName: "キャリアアップ助成金（正社員化コース）",
        sourceUrl: "https://www.mhlw.go.jp/",
        requirementCount: 4,
        confirmedRequirementCount: 1,
        unconfirmedRequirementCount: 3,
        basis: ["有期雇用の従業員あり"],
      },
    ],
    courses: [{ id: "course", name: "トライアル雇用助成金", sourceUrl: "https://www.mhlw.go.jp/" }],
    onGenerate: () => undefined,
  },
};
