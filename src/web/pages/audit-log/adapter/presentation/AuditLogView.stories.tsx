import type { Meta, StoryObj } from "@storybook/react-vite";
import type { AuditEventRecord } from "../../domain/types";
import { AuditLogView } from "./AuditLogView";

const meta = { title: "Pages/AuditLogView", component: AuditLogView } satisfies Meta<typeof AuditLogView>;
export default meta;

const sampleEvents: AuditEventRecord[] = [
  {
    id: "audit-3",
    tenantId: "sample-office",
    actorUserId: "sample-owner",
    action: "POST /api/roles",
    targetPath: "/api/roles",
    status: 201,
    occurredAt: "2027-01-01T03:12:00Z",
  },
  {
    id: "audit-2",
    tenantId: "sample-office",
    actorUserId: "sample-staff",
    action: "tenant.data.export",
    targetPath: "/api/tenant/data-export",
    status: 200,
    occurredAt: "2026-12-31T08:40:00Z",
  },
  {
    id: "audit-1",
    tenantId: "sample-office",
    actorUserId: "sample-owner",
    action: "PUT /api/users/:id/roles",
    targetPath: "/api/users/sample-staff/roles",
    status: 403,
    occurredAt: "2026-12-30T00:05:00Z",
  },
];

const base = { offset: 0, limit: 50, onOffsetChange: () => undefined };

export const Loading: StoryObj<typeof meta> = { args: { ...base, state: { status: "loading" } } };
export const RequestFailed: StoryObj<typeof meta> = { args: { ...base, state: { status: "error" } } };
export const Empty: StoryObj<typeof meta> = { args: { ...base, state: { status: "ready", events: [] } } };
export const WithEvents: StoryObj<typeof meta> = { args: { ...base, state: { status: "ready", events: sampleEvents } } };
export const SecondPage: StoryObj<typeof meta> = { args: { ...base, offset: 50, limit: 3, state: { status: "ready", events: sampleEvents } } };
