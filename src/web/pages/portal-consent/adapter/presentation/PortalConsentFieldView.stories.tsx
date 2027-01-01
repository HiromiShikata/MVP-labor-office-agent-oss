import type { Meta, StoryObj } from "@storybook/react-vite";
import { PortalConsentFieldView } from "./PortalConsentFieldView";

const meta = { title: "Portal/ConsentFieldView", component: PortalConsentFieldView } satisfies Meta<typeof PortalConsentFieldView>;
export default meta;

export const ConsentRequired: StoryObj<typeof meta> = {
  args: {
    notice: {
      purpose: "労務手続きの作成と進捗管理のために利用します。",
      retention: "手続きの完了と確認に必要な期間保存します。",
    },
  },
};

export const NoticeUnavailable: StoryObj<typeof meta> = {
  args: { notice: null },
};
