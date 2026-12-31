import type { Meta, StoryObj } from "@storybook/react-vite";
import { PortalStatusBadgeView } from "../../../portal-status/adapter/presentation/PortalStatusBadgeView";
import { PortalDetailHeaderView } from "./PortalDetailHeaderView";

const meta = { title: "Portal/DetailHeaderView", component: PortalDetailHeaderView } satisfies Meta<typeof PortalDetailHeaderView>;
export default meta;

export const ProcedureWaitingForInformation: StoryObj<typeof meta> = {
  args: {
    collectionLabel: "手続き",
    collectionPath: "/portal/procedures",
    title: "資格取得届",
    badge: <PortalStatusBadgeView tone="warning" label="情報待ち" />,
  },
};

export const ConsultationAnswered: StoryObj<typeof meta> = {
  args: {
    collectionLabel: "相談履歴",
    collectionPath: "/portal/consultations",
    title: "雇用契約の更新について",
    badge: <PortalStatusBadgeView tone="success" label="回答済み" />,
  },
};
