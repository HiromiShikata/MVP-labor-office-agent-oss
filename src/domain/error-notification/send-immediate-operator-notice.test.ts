import { describe, expect, it, vi } from "vitest";
import { MailConfigurationError } from "../mail/mail-sender";
import type { OperatorErrorEvent } from "./operator-error-event";
import type { OperatorErrorNotificationDeps } from "./operator-error-notification-deps";
import { sendImmediateOperatorNotice } from "./send-immediate-operator-notice";

const event: OperatorErrorEvent = { occurredAt: "2026-12-28T01:02:03.000Z", routeKind: "/api/clients/:id", errorKind: "Error" };
const dependencies = (enabled: boolean, send: (message: { to: string; subject: string; textBody: string }) => Promise<void>) =>
  ({
    enabled,
    eventRepository: { save: async () => undefined, listUnsent: async () => [], markSent: async () => undefined },
    loadMailConfig: () => ({ sender: { send }, operatorAddress: "operator@example.com" }),
    now: () => new Date("2026-12-28T04:05:06.000Z"),
    newId: () => "event-id",
  }) as unknown as OperatorErrorNotificationDeps;

describe("sendImmediateOperatorNotice", () => {
  it("sends one safe plain-text notice with count one when enabled", async () => {
    const messages: Array<{ to: string; subject: string; textBody: string }> = [];
    await sendImmediateOperatorNotice(
      dependencies(true, async (message) => {
        messages.push(message);
      }),
      event,
    );
    expect(messages).toHaveLength(1);
    expect(messages[0]).toMatchObject({ to: "operator@example.com", subject: expect.any(String) });
    expect(messages[0].textBody).toContain("2026-12-28T01:02:03.000Z");
    expect(messages[0].textBody).toContain("/api/clients/:id");
    expect(messages[0].textBody).toContain("Error");
    expect(messages[0].textBody).toContain("1");
    expect(messages[0].textBody).not.toMatch(/相談|recipient@example.com|password|token/i);
  });

  it("does nothing when disabled and swallows send failures", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    await sendImmediateOperatorNotice(
      dependencies(false, async () => {
        throw new Error("secret");
      }),
      event,
    );
    expect(log).not.toHaveBeenCalled();
    log.mockRestore();
  });

  it("logs missing mail configuration variable names without sending", async () => {
    const messages: Array<{ to: string; subject: string; textBody: string }> = [];
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);

    try {
      await sendImmediateOperatorNotice(
        {
          ...dependencies(true, async (message) => {
            messages.push(message);
          }),
          loadMailConfig: () => {
            throw new MailConfigurationError("Missing mail configuration: OPERATOR_NOTIFICATION_ADDRESS");
          },
        },
        event,
      );

      expect(JSON.stringify(log.mock.calls)).toContain("OPERATOR_NOTIFICATION_ADDRESS");
      expect(messages).toEqual([]);
    } finally {
      log.mockRestore();
    }
  });
});
