import type { Meta, StoryObj } from "@storybook/react-vite";
import { TenantsView } from "./TenantsView";

const meta = { component: TenantsView, title: "Pages/ManageTenants/TenantsView" } satisfies Meta<typeof TenantsView>;
export default meta;
type Story = StoryObj<typeof meta>;
const tenants = [{ id: "tenant-1", name: "架空事務所株式会社", ownerEmail: "owner@example.com", createdAt: "2026-12-26T00:00:00Z" }];
export const Default: Story = { args: { tenants, loading: false, failed: false, onOpenCreate: () => undefined } };
export const Empty: Story = { args: { tenants: [], loading: false, failed: false, onOpenCreate: () => undefined } };
export const Loading: Story = { args: { tenants: [], loading: true, failed: false, onOpenCreate: () => undefined } };
