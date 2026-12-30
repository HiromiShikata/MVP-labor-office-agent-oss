import { describe, expect, it } from "vitest";
import { extractWorkersDevUrl, resolveHealthUrl } from "./deployed-url";

describe("extractWorkersDevUrl", () => {
  it("extracts the first workers.dev URL from deploy output", () => {
    const output = "Deployed labor-office-agent-mvp triggers (1.2 sec)\n  https://labor-office-agent-mvp.example-sub.workers.dev";

    expect(extractWorkersDevUrl(output)).toBe("https://labor-office-agent-mvp.example-sub.workers.dev");
  });

  it("returns null when deploy output has no workers.dev URL", () => {
    expect(extractWorkersDevUrl("Deployed labor-office-agent-mvp without a URL")).toBeNull();
  });
});

describe("resolveHealthUrl", () => {
  it.each([
    {
      name: "uses the custom route",
      input: { customRoute: "app.example.com", workersDevUrl: "https://labor-office-agent-mvp.workers.dev" },
      expected: "https://app.example.com/health",
    },
    {
      name: "falls back to the workers.dev URL",
      input: { customRoute: null, workersDevUrl: "https://labor-office-agent-mvp.workers.dev" },
      expected: "https://labor-office-agent-mvp.workers.dev/health",
    },
  ])("$name", ({ input, expected }) => {
    expect(resolveHealthUrl(input)).toBe(expected);
  });

  it("throws when neither health URL source is set", () => {
    expect(() => resolveHealthUrl({ customRoute: null, workersDevUrl: null })).toThrow();
  });
});
