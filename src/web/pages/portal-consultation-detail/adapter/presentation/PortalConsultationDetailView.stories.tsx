import type { Meta, StoryObj } from "@storybook/react-vite";
import { PortalConsultationDetailView } from "./PortalConsultationDetailView";

const meta = { title: "Portal/ConsultationDetailView", component: PortalConsultationDetailView } satisfies Meta<typeof PortalConsultationDetailView>;
export default meta;

const consultation = {
  id: "consultation-1",
  clientId: "client-example",
  subject: "在宅勤務の申請手続き",
  question: "在宅勤務を始めるために必要な社内手続きを教えてください。",
};

export const AutoAnswered: StoryObj<typeof meta> = {
  args: {
    consultation: {
      ...consultation,
      status: "auto_answered",
      answer: {
        body: "就業規則と社内申請の手順を確認してください。[1]",
        citations: [
          {
            title: "労働基準法",
            locator: "第39条第3項",
            sourceUrl: "https://laws.e-gov.go.jp/api/2/law_data/322AC0000000049",
            excerpt: "次に掲げる労働者の有給休暇の日数については、厚生労働省令で定める日数とする。…",
          },
        ],
      },
    },
    onFollowUp: () => {},
    consentField: null,
    errorMessage: null,
  },
};

export const WaitingForReview: StoryObj<typeof meta> = {
  args: {
    consultation: { ...consultation, status: "needs_review", reasons: ["insufficient_evidence"] },
    onFollowUp: () => {},
    consentField: null,
    errorMessage: null,
  },
};
