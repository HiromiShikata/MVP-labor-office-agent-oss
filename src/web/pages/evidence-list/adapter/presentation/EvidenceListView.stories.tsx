import type { Meta, StoryObj } from "@storybook/react-vite";
import { EvidenceListView } from "./EvidenceListView";

const meta = { title: "Pages/EvidenceListView", component: EvidenceListView } satisfies Meta<typeof EvidenceListView>;
export default meta;
export const Empty: StoryObj<typeof meta> = {
  args: { records: [], onSelect: () => undefined, offset: 0, total: 0, onOffsetChange: () => undefined },
};
export const Laws: StoryObj<typeof meta> = {
  args: {
    records: [
      {
        id: "law",
        kind: "law",
        title: "労働基準法",
        locator: "第32条",
        sourceUrl: "https://laws.e-gov.go.jp/api/2/law_data/322AC0000000049",
        sourceVersion: "current",
        effectiveOn: "2026-07-17",
        body: "使用者は、労働者に、休憩時間を除き一週間について四十時間を超えて、労働させてはならない。",
      },
      {
        id: "guidance",
        kind: "guidance",
        title: "厚生労働省 労働基準法 Q&A",
        locator: "",
        sourceUrl: "https://www.mhlw.go.jp/",
        sourceVersion: "current",
        effectiveOn: null,
      },
    ],
    onSelect: () => undefined,
    offset: 0,
    total: 3,
    onOffsetChange: () => undefined,
  },
};
