import { describe, expect, it } from "vitest";
import type { OperatorErrorNotificationDeps } from "./operator-error-notification-deps";
import { runScheduledWithOperatorNotice } from "./run-scheduled-with-operator-notice";

const dependencies = (enabled: boolean, sent: unknown[]) =>
  ({
    enabled,
    eventRepository: { save: async () => undefined, listUnsent: async () => [], markSent: async () => undefined },
    loadMailConfig: () => ({
      sender: {
        send: async (message: unknown) => {
          sent.push(message);
        },
      },
      operatorAddress: "operator@example.com",
    }),
    now: () => new Date("2026-12-28T04:05:06.000Z"),
    newId: () => "event-id",
  }) as unknown as OperatorErrorNotificationDeps;

describe("runScheduledWithOperatorNotice", () => {
  it("rethrows the original scheduled error after an enabled immediate notice", async () => {
    const sent: unknown[] = [];
    const original = new Error("scheduled failure");
    await expect(
      runScheduledWithOperatorNotice(dependencies(true, sent), {
        cron: "0 0 * * *",
        run: async () => {
          throw original;
        },
      }),
    ).rejects.toBe(original);
    expect(sent).toHaveLength(1);
  });

  it("uses cron as the route kind for scheduled failures", async () => {
    const sent: unknown[] = [];
    await expect(
      runScheduledWithOperatorNotice(dependencies(true, sent), {
        cron: "0 0 * * *",
        run: async () => {
          throw new Error("scheduled failure");
        },
      }),
    ).rejects.toThrow("scheduled failure");

    const message = sent[0] as { textBody: string };
    expect(message.textBody).toContain("route: cron");
    expect(message.textBody).not.toContain("0 0 * * *");
  });

  it("does not notify when disabled", async () => {
    const sent: unknown[] = [];
    await expect(runScheduledWithOperatorNotice(dependencies(false, sent), { cron: "0 0 * * *", run: async () => undefined })).resolves.toBeUndefined();
    expect(sent).toEqual([]);
  });
});
