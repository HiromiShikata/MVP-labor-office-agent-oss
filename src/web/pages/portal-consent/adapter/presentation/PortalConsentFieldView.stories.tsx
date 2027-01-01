import type { Meta, StoryObj } from "@storybook/react-vite";
import { PortalConsentFieldView } from "./PortalConsentFieldView";

const meta = { title: "Portal/ConsentFieldView", component: PortalConsentFieldView } satisfies Meta<typeof PortalConsentFieldView>;
export default meta;

export const ConsentRequired: StoryObj<typeof meta> = {
  args: {
    notice: {
      purpose: "利用目的は、労務相談への回答案と入退社等の手続き案の作成、期限の管理、回答の品質の確認です。",
      answerReview: "回答案は AI が作り、社会保険労務士が内容を確かめてから返信します。",
      processing: "入力した内容は Cloudflare Workers AI で処理され、AI の学習には使われません。",
      retention: "必要な期間だけ保存し、不要となったデータは削除します。",
      consent: "個人データを入力して送信する前に、内容を確認し同意してください。",
    },
  },
};

export const NoticeUnavailable: StoryObj<typeof meta> = {
  args: { notice: null },
};
