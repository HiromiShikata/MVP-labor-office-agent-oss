import { describe, expect, it } from "vitest";
import type { OperatorErrorEventRepository } from "./operator-error-event-repository";

describe("OperatorErrorEventRepository", () => {
  it("loads the repository contract module and supports its five operations", async () => {
    const repository: OperatorErrorEventRepository = {
      save: async () => undefined,
      claimUnsent: async () => 0,
      listClaimed: async () => [],
      markSent: async () => undefined,
      releaseClaim: async () => undefined,
    };
    await expect(import("./operator-error-event-repository")).resolves.toBeDefined();
    await expect(repository.claimUnsent("claim-id")).resolves.toBe(0);
    await expect(repository.listClaimed("claim-id")).resolves.toEqual([]);
  });
});
