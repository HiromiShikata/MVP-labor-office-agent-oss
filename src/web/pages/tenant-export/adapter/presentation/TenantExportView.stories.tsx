import type { Meta, StoryObj } from "@storybook/react-vite";
import { TenantExportView } from "./TenantExportView";

const meta = { title: "Pages/TenantExportView", component: TenantExportView } satisfies Meta<typeof TenantExportView>;
export default meta;

const base = { onExport: () => undefined };

export const Idle: StoryObj<typeof meta> = { args: { ...base, phase: "idle" } };
export const Exporting: StoryObj<typeof meta> = { args: { ...base, phase: "exporting" } };
export const Saved: StoryObj<typeof meta> = { args: { ...base, phase: "saved" } };
export const Unavailable: StoryObj<typeof meta> = { args: { ...base, phase: "unavailable" } };
export const Failed: StoryObj<typeof meta> = { args: { ...base, phase: "failed" } };
