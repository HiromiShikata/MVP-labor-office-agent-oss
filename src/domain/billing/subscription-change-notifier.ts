export type SubscriptionChangeKind = "started" | "payment_failed" | "scheduled_cancel" | "stopped" | "ended" | "updated";

export type SubscriptionChange = { kind: SubscriptionChangeKind; tenantId: string };

export type SubscriptionChangeNotifier = {
  notify(change: SubscriptionChange): Promise<void>;
};

export type TenantContractRepository = {
  findContractEndedAt(tenantId: string): Promise<string | null>;
};
