import type { Meta, StoryObj } from "@storybook/react-vite";
import { ProcedureDetailView } from "./ProcedureDetailView";

const meta = { title: "Pages/ProcedureDetailView", component: ProcedureDetailView } satisfies Meta<typeof ProcedureDetailView>;
export default meta;
const filing = {
  monthlyPayYen: 347000,
  health: { grade: 24, standardRemunerationYen: 347000 },
  pension: { grade: 21, standardRemunerationYen: 347000 },
  premiumBreakdown: [
    { item: "health" as const, rate: 0.0973, employeeAmountYen: 15568 },
    { item: "care" as const, rate: 0.0162, employeeAmountYen: 2592 },
    { item: "support" as const, rate: 0.0023, employeeAmountYen: 368 },
    { item: "pension" as const, rate: 0.183, employeeAmountYen: 29280 },
  ],
};
export const Drafted: StoryObj<typeof meta> = {
  args: {
    onApprove: () => undefined,
    model: {
      procedure: { id: "procedure", clientId: "client", kind: "social_insurance_acquisition", status: "drafted" },
      draft: { fields: {}, missingRequiredFields: [] },
      deadlineOn: "2028-03-19",
      detail: {
        clientName: "架空商事株式会社",
        employee: { displayName: "架空 花子", ageYears: 39, hiredOn: "2028-03-14", leaveDate: null },
        filing,
        deadlineRule: "事実発生から5日以内",
        basis: [
          {
            title: "健康保険法施行規則",
            locator: "第24条",
            body: "法第四十八条の規定による被保険者の資格の取得に関する届出は、当該事実があった日から五日以内に行うものとする。",
            sourceUrl: "https://laws.e-gov.go.jp/api/2/law_data/215M10000008036",
          },
        ],
        questions: [{ question: "入社日を教えてください。", answer: "2027年1月13日です。" }],
      },
    },
  },
};
export const Empty: StoryObj<typeof meta> = {
  args: {
    onApprove: () => undefined,
    model: {
      procedure: { id: "procedure", clientId: "client", kind: "social_insurance_loss", status: "submission_waiting" },
      draft: { fields: {}, missingRequiredFields: [] },
      deadlineOn: null,
      detail: { clientName: null, employee: null, filing: null, deadlineRule: null, basis: [], questions: [] },
    },
  },
};
