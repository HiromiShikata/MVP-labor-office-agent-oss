import type { Meta, StoryObj } from "@storybook/react-vite";
import { PortalProcedureDetailView } from "./PortalProcedureDetailView";

const meta = { title: "Portal/ProcedureDetailView", component: PortalProcedureDetailView } satisfies Meta<typeof PortalProcedureDetailView>;
export default meta;

const procedure = {
  id: "procedure-1",
  kind: "social_insurance_acquisition",
  clientName: "架空製造株式会社",
  employeeName: "架空 花子",
  eventDate: "2028-03-14",
  deadlineRule: "事実発生日から 5 日以内　（健康保険法施行規則第24条）",
};

export const CollectingInformation: StoryObj<typeof meta> = {
  args: {
    procedure: {
      ...procedure,
      status: "collecting_info",
      information: [
        { fieldKey: "displayName", label: "氏名", format: "text", options: [], value: "架空 花子" },
        { fieldKey: "monthlyPayYen", label: "報酬月額", format: "yen", options: [], value: "347000" },
        { fieldKey: "address", label: "住所", format: "text", options: [], value: null },
        { fieldKey: "hasDependents", label: "扶養の有無", format: "text", options: ["なし", "あり"], value: null },
      ],
    },
    onAnswer: () => {},
    errorMessage: null,
  },
};

export const Completed: StoryObj<typeof meta> = {
  args: {
    procedure: {
      ...procedure,
      status: "drafted",
      information: [{ fieldKey: "address", label: "住所", format: "text", options: [], value: "千葉県流山市" }],
    },
    onAnswer: () => {},
    errorMessage: null,
  },
};
