import { MailConfigurationError } from "../mail/mail-sender";
import type { OperatorErrorEvent } from "./operator-error-event";
import type { OperatorErrorNotificationDeps } from "./operator-error-notification-deps";

export const sendImmediateOperatorNotice = async (deps: OperatorErrorNotificationDeps, event: OperatorErrorEvent): Promise<void> => {
  if (!deps.enabled) return;
  try {
    const mailConfig = deps.loadMailConfig();
    await mailConfig.sender.send({
      to: mailConfig.operatorAddress,
      subject: "Operator error notification",
      textBody: `occurredAt: ${event.occurredAt}\nroute: ${event.routeKind}\nerrorKind: ${event.errorKind}\ncount: 1`,
    });
  } catch (error) {
    console.error("operator error notice send failed", {
      routeKind: event.routeKind,
      errorKind: event.errorKind,
      ...(error instanceof MailConfigurationError ? { detail: error.message } : {}),
    });
  }
};
