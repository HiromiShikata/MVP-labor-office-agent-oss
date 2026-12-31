import { describe, expect, it } from "vitest";
import { resolveSeedWranglerArgs } from "./resolve-seed-wrangler-args";

describe("resolveSeedWranglerArgs", () => {
  const cases = [
    { name: "defaults to local D1", argv: [], expected: ["d1", "execute", "labor-office-agent-mvp", "--local", "--file=db/seed/demo-seed.sql"] },
    {
      name: "uses remote D1 only for the production target",
      argv: ["--target=production"],
      expected: ["d1", "execute", "labor-office-agent-mvp", "--remote", "--file=db/seed/demo-seed.sql"],
    },
  ];

  it.each(cases)("$name", ({ argv, expected }) => {
    expect(resolveSeedWranglerArgs(argv)).toEqual(expected);
  });

  it("rejects an unknown argument", () => {
    expect(() => resolveSeedWranglerArgs(["--remote"])).toThrow(Error);
  });
});
