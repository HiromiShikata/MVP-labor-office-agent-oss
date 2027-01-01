export type SubscriptionChangeKind = "started" | "payment_failed" | "scheduled_cancel" | "stopped" | "ended" | "updated";

export type SubscriptionChange = { kind: SubscriptionChangeKind; tenantId: string };

export type SubscriptionChangeNotifier = {
  notify(change: SubscriptionChange): Promise<void>;
};

export type TenantContractRepository = {
  markEnded(tenantId: string, endedAt: string): Promise<void>;
  clearEnded(tenantId: string): Promise<void>;
  findContractEndedAt(tenantId: string): Promise<string | null>;
};

export const subscriptionChangeNotifierWithContractEnd = (deps: {
  tenantContractRepository: Pick<TenantContractRepository, "markEnded" | "clearEnded">;
  notifier: SubscriptionChangeNotifier;
  nowIso: () => string;
}): SubscriptionChangeNotifier => ({
  notify: async (change) => {
    if (change.kind === "ended") await deps.tenantContractRepository.markEnded(change.tenantId, deps.nowIso());
    else if (change.kind !== "stopped") await deps.tenantContractRepository.clearEnded(change.tenantId);
    await deps.notifier.notify(change);
  },
});
