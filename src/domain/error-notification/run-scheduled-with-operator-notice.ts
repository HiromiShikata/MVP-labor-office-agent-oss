import type { OperatorErrorNotificationDeps } from "./operator-error-notification-deps";
import { errorKind } from "./record-http-error-event";
import { sendImmediateOperatorNotice } from "./send-immediate-operator-notice";

export const runScheduledWithOperatorNotice = async (deps: OperatorErrorNotificationDeps, input: { cron: string; run: () => Promise<void> }): Promise<void> => {
  if (!deps.enabled) return input.run();
  try {
    await input.run();
  } catch (error) {
    await sendImmediateOperatorNotice(deps, { occurredAt: deps.now().toISOString(), routeKind: "cron", errorKind: errorKind(error) });
    throw error;
  }
};
