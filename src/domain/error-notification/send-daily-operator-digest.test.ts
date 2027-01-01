import { describe, expect, it, vi } from "vitest";
import { MailConfigurationError } from "../mail/mail-sender";
import type { OperatorErrorEvent } from "./operator-error-event";
import type { OperatorErrorNotificationDeps } from "./operator-error-notification-deps";
import { sendDailyOperatorDigest } from "./send-daily-operator-digest";

type StoredEvent = { id: string; event: OperatorErrorEvent; claimId: string | null; sentAt: string | null };

const inMemoryRepository = (events: Array<{ id: string; event: OperatorErrorEvent }>, options: { failMarkSent?: boolean } = {}) => {
  const rows: StoredEvent[] = events.map((row) => ({ ...row, claimId: null, sentAt: null }));
  const released: string[] = [];
  const repository = {
    save: async () => undefined,
    claimUnsent: async (claimId: string) => {
      let changes = 0;
      for (const row of rows) {
        if (row.sentAt === null && row.claimId === null) {
          row.claimId = claimId;
          changes += 1;
        }
      }
      return changes;
    },
    listClaimed: async (claimId: string) => rows.filter((row) => row.claimId === claimId).map(({ id, event }) => ({ id, event })),
    markSent: async (claimId: string, sentAt: string) => {
      if (options.failMarkSent) throw new Error("mark failed");
      for (const row of rows) if (row.claimId === claimId && row.sentAt === null) row.sentAt = sentAt;
    },
    releaseClaim: async (claimId: string) => {
      released.push(claimId);
      for (const row of rows) if (row.claimId === claimId && row.sentAt === null) row.claimId = null;
    },
  };
  return { repository, rows, released };
};

const dependencies = (
  enabled: boolean,
  events: Array<{ id: string; event: OperatorErrorEvent }>,
  send: (message: { to: string; subject: string; textBody: string }) => Promise<void>,
  options: { failMarkSent?: boolean; loadMailConfig?: () => never } = {},
) => {
  const store = inMemoryRepository(events, options);
  let claimCount = 0;
  const deps = {
    enabled,
    eventRepository: store.repository,
    loadMailConfig: options.loadMailConfig ?? (() => ({ sender: { send }, operatorAddress: "operator@example.com" })),
    now: () => new Date("2026-12-28T05:06:07.000Z"),
    newId: () => {
      claimCount += 1;
      return `claim-${claimCount}`;
    },
  } as unknown as OperatorErrorNotificationDeps;
  return { deps, ...store };
};

const unsentEvents = [
  { id: "one", event: { occurredAt: "2026-12-28T01:00:00.000Z", routeKind: "/api/a", errorKind: "Error" } },
  { id: "two", event: { occurredAt: "2026-12-28T02:00:00.000Z", routeKind: "/api/a", errorKind: "Error" } },
  { id: "three", event: { occurredAt: "2026-12-28T03:00:00.000Z", routeKind: "/api/b", errorKind: "TypeError" } },
];

describe("sendDailyOperatorDigest", () => {
  it("groups the events it claimed into one mail and marks exactly those events sent", async () => {
    const messages: Array<{ to: string; subject: string; textBody: string }> = [];
    const { deps, rows } = dependencies(true, unsentEvents, async (message) => {
      messages.push(message);
    });
    await sendDailyOperatorDigest(deps);
    expect(messages).toHaveLength(1);
    expect(messages[0].textBody).toContain("/api/a");
    expect(messages[0].textBody).toContain("2026-12-28T01:00:00.000Z");
    expect(messages[0].textBody).toContain("2026-12-28T02:00:00.000Z");
    expect(rows.map((row) => row.sentAt)).toEqual(["2026-12-28T05:06:07.000Z", "2026-12-28T05:06:07.000Z", "2026-12-28T05:06:07.000Z"]);
  });

  it("sends one mail and marks each event once when two runs overlap", async () => {
    const messages: Array<{ to: string; subject: string; textBody: string }> = [];
    const { deps, rows } = dependencies(true, unsentEvents, async (message) => {
      messages.push(message);
    });
    await Promise.all([sendDailyOperatorDigest(deps), sendDailyOperatorDigest(deps)]);
    expect(messages).toHaveLength(1);
    expect(rows.every((row) => row.sentAt === "2026-12-28T05:06:07.000Z")).toBe(true);
  });

  it("releases its claim when the mail is refused so that the next run sends the events", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const messages: Array<{ to: string; subject: string; textBody: string }> = [];
    let refuse = true;
    const { deps, rows, released } = dependencies(true, [unsentEvents[0]], async (message) => {
      if (refuse) throw new Error("secret");
      messages.push(message);
    });
    await sendDailyOperatorDigest(deps);
    expect(released).toEqual(["claim-1"]);
    expect(rows[0]).toEqual({ ...unsentEvents[0], claimId: null, sentAt: null });
    refuse = false;
    await sendDailyOperatorDigest(deps);
    expect(messages).toHaveLength(1);
    expect(rows[0].sentAt).toBe("2026-12-28T05:06:07.000Z");
    log.mockRestore();
  });

  it("logs the missing configuration name without a value and releases the claim", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { deps, rows, released } = dependencies(true, unsentEvents, async () => undefined, {
      loadMailConfig: () => {
        throw new MailConfigurationError("Missing mail configuration: OPERATOR_NOTIFICATION_ADDRESS");
      },
    });
    await sendDailyOperatorDigest(deps);
    expect(log).toHaveBeenCalledOnce();
    expect(log.mock.calls[0]).toEqual([
      "daily operator error digest failed",
      { errorKind: "MailConfigurationError", detail: "Missing mail configuration: OPERATOR_NOTIFICATION_ADDRESS" },
    ]);
    expect(released).toEqual(["claim-1"]);
    expect(rows.every((row) => row.claimId === null && row.sentAt === null)).toBe(true);
    log.mockRestore();
  });

  it("keeps the claim when the mail went out but marking it sent failed, so that no event is sent twice", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { deps, released, rows } = dependencies(true, [unsentEvents[0]], async () => undefined, { failMarkSent: true });
    await sendDailyOperatorDigest(deps);
    expect(released).toEqual([]);
    expect(rows[0].claimId).toBe("claim-1");
    expect(rows[0].sentAt).toBeNull();
    log.mockRestore();
  });

  it("does nothing when disabled or when no unsent event exists", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const disabled = dependencies(false, unsentEvents, async () => {
      throw new Error("must not send");
    });
    await sendDailyOperatorDigest(disabled.deps);
    expect(disabled.rows.every((row) => row.claimId === null)).toBe(true);
    const empty = dependencies(true, [], async () => {
      throw new Error("must not send");
    });
    await sendDailyOperatorDigest(empty.deps);
    expect(empty.released).toEqual([]);
    expect(log).not.toHaveBeenCalled();
    log.mockRestore();
  });
});
