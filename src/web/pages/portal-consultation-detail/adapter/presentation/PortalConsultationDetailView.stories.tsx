import type { Meta, StoryObj } from "@storybook/react-vite";
import { PortalConsultationDetailView } from "./PortalConsultationDetailView";

const meta = { title: "Portal/ConsultationDetailView", component: PortalConsultationDetailView } satisfies Meta<typeof PortalConsultationDetailView>;
export default meta;

const consultation = {
  id: "consultation-1",
  clientId: "client-example",
  subject: "週3日勤務のパートの有給休暇",
  question: "週3日・1日6時間で働くパートが入社から6か月たちました。有給休暇は何日与えればよいでしょうか。",
};

export const AutoAnswered: StoryObj<typeof meta> = {
  args: {
    consultation: {
      ...consultation,
      status: "auto_answered",
      answer: {
        body: "継続勤務6か月の付与日数は5日です。[1]",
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
  args: { consultation: { ...consultation, status: "needs_review" }, onFollowUp: () => {}, consentField: null, errorMessage: null },
};
