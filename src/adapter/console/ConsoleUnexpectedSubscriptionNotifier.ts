import type { UnexpectedSubscription, UnexpectedSubscriptionNotifier } from "../../domain/billing/unexpected-subscription-notifier";

export class ConsoleUnexpectedSubscriptionNotifier implements UnexpectedSubscriptionNotifier {
  async notifyUnexpectedSubscription(change: UnexpectedSubscription): Promise<void> {
    console.error(`Unexpected second Stripe subscription ${change.stripeSubscriptionId} for tenant ${change.tenantId}`);
  }
}
