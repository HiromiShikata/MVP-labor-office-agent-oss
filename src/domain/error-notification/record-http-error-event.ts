import type { OperatorErrorNotificationDeps } from "./operator-error-notification-deps";

const errorKind = (error: unknown): string => {
  if (!(error instanceof Error)) return "UnknownError";
  const sanitized = error.name.replace(/[^A-Za-z0-9_.-]/g, "").slice(0, 64);
  return sanitized || "UnknownError";
};

export const recordHttpErrorEvent = async (deps: OperatorErrorNotificationDeps, input: { error: unknown; routePath: string }): Promise<void> => {
  if (!deps.enabled) return;
  const kind = errorKind(input.error);
  try {
    await deps.eventRepository.save({ occurredAt: deps.now().toISOString(), routeKind: input.routePath, errorKind: kind });
  } catch {
    console.error("operator error event save failed", { routeKind: input.routePath, errorKind: kind });
  }
};

export { errorKind };
