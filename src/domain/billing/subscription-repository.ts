import type { Subscription } from "./subscription";

export type SubscriptionRepository = {
  findByTenantId(tenantId: string | null): Promise<Subscription | null>;
  save(subscription: Subscription): Promise<void>;
};
