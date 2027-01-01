import { MailConfigurationError } from "../mail/mail-sender";
import type { OperatorErrorNotificationDeps } from "./operator-error-notification-deps";

const errorKindOf = (error: unknown): string => (error instanceof Error ? error.constructor.name : typeof error);

export const sendDailyOperatorDigest = async (deps: OperatorErrorNotificationDeps): Promise<void> => {
  if (!deps.enabled) return;
  const claimId = deps.newId();
  let claimed = false;
  let mailSent = false;
  try {
    if ((await deps.eventRepository.claimUnsent(claimId)) === 0) return;
    claimed = true;
    const events = await deps.eventRepository.listClaimed(claimId);
    const groups = new Map<string, { routeKind: string; errorKind: string; count: number; earliest: string; latest: string }>();
    for (const { event } of events) {
      const key = `${event.routeKind}\u0000${event.errorKind}`;
      const existing = groups.get(key);
      if (existing) {
        existing.count += 1;
        if (event.occurredAt < existing.earliest) existing.earliest = event.occurredAt;
        if (event.occurredAt > existing.latest) existing.latest = event.occurredAt;
      } else groups.set(key, { routeKind: event.routeKind, errorKind: event.errorKind, count: 1, earliest: event.occurredAt, latest: event.occurredAt });
    }
    const textBody = [...groups.values()]
      .map((group) => `route: ${group.routeKind}\nerrorKind: ${group.errorKind}\ncount: ${group.count}\nearliest: ${group.earliest}\nlatest: ${group.latest}`)
      .join("\n\n");
    const mailConfig = deps.loadMailConfig();
    await mailConfig.sender.send({ to: mailConfig.operatorAddress, subject: "Daily operator error digest", textBody });
    mailSent = true;
    await deps.eventRepository.markSent(claimId, deps.now().toISOString());
  } catch (error) {
    if (claimed && !mailSent) {
      try {
        await deps.eventRepository.releaseClaim(claimId);
      } catch (releaseError) {
        console.error("daily operator error digest claim release failed", { errorKind: errorKindOf(releaseError) });
      }
    }
    console.error("daily operator error digest failed", {
      errorKind: errorKindOf(error),
      ...(error instanceof MailConfigurationError ? { detail: error.message } : {}),
    });
  }
};
