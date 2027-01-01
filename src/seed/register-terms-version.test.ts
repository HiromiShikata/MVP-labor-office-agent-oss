import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { registerTermsVersion } from "./register-terms-version";

type Call = { file: string; args: string[]; sql: string };
const bodyFileArgument = (args: string[]) => args.find((value) => value.startsWith("--file="))?.slice("--file=".length) ?? "";
const recordingRunner = (changes: number[]) => {
  const calls: Call[] = [];
  const run = (file: string, args: string[]) => {
    calls.push({ file, args, sql: readFileSync(bodyFileArgument(args), "utf8") });
    return JSON.stringify([{ results: [], success: true, meta: { changes: changes.shift() ?? 0 } }]);
  };
  return { calls, run };
};
const argsOf = (argv: string[]) => ["--kind=terms-of-service", "--name=2026-12", "--effective-at=2026-12-01T00:00:00.000Z", ...argv];
const bodyFileWith = (content: string) => {
  const directory = mkdtempSync(join(tmpdir(), "terms-version-test-"));
  const bodyFile = join(directory, "body.txt");
  writeFileSync(bodyFile, content);
  return bodyFile;
};

describe("register terms version script", () => {
  it("C2 writes a new version to the local D1 by default", () => {
    const runner = recordingRunner([1]);
    const bodyFile = bodyFileWith("original body");
    expect(() => registerTermsVersion(argsOf([`--body-file=${bodyFile}`]), runner.run)).not.toThrow();
    expect(runner.calls).toHaveLength(1);
    const [call] = runner.calls;
    expect(call.file).toBe("npx");
    expect(call.args).toEqual(expect.arrayContaining(["wrangler", "d1", "execute", "labor-office-agent-mvp", "--local", "--json"]));
    expect(call.args).not.toContain("--remote");
    expect(call.sql).toContain("INSERT INTO terms_versions");
    expect(call.sql).toContain("'original body'");
    expect(call.sql).toContain("'terms-of-service'");
    expect(call.sql).toContain("'2026-12'");
  });

  it("C1 refuses a second version with the same kind and name without writing its body", () => {
    const runner = recordingRunner([1, 0]);
    const first = bodyFileWith("original body");
    const second = bodyFileWith("changed body");
    registerTermsVersion(argsOf([`--body-file=${first}`]), runner.run);
    let duplicateError: unknown;
    try {
      registerTermsVersion(argsOf([`--body-file=${second}`]), runner.run);
    } catch (error) {
      duplicateError = error;
    }
    expect(String(duplicateError)).toContain("terms-of-service");
    expect(String(duplicateError)).toContain("2026-12");
    expect(String(duplicateError)).toMatch(/version already exists/i);
    expect(runner.calls[1].sql).toContain("'changed body'");
  });

  it("C2 does not target production unless --target=production is explicitly supplied", () => {
    const runner = recordingRunner([1, 1]);
    registerTermsVersion(argsOf([`--body-file=${bodyFileWith("body")}`]), runner.run);
    registerTermsVersion(argsOf([`--body-file=${bodyFileWith("body")}`, "--target=production"]), runner.run);
    expect(runner.calls[0].args).toContain("--local");
    expect(runner.calls[0].args).not.toContain("--remote");
    expect(runner.calls[1].args).toContain("--remote");
    expect(runner.calls[1].args).not.toContain("--local");
  });

  it("C4 refuses a production write whose body still has an unfilled square-bracket field, without calling wrangler", () => {
    const runner = recordingRunner([1]);
    const bodyFile = bodyFileWith("施行日は[施行日]とします。送信先は[外部送信先]です。");
    expect(() => registerTermsVersion(argsOf([`--body-file=${bodyFile}`, "--target=production"]), runner.run)).toThrow(/unfilled field/);
    expect(runner.calls).toHaveLength(0);
  });

  it("C4 refuses a production write whose body has a full-width square-bracket field", () => {
    const runner = recordingRunner([1]);
    const bodyFile = bodyFileWith("動作環境は［動作環境］です。");
    expect(() => registerTermsVersion(argsOf([`--body-file=${bodyFile}`, "--target=production"]), runner.run)).toThrow(/unfilled field/);
    expect(runner.calls).toHaveLength(0);
  });

  it("C4 accepts a production write once every field is filled, and still allows an unfilled body locally", () => {
    const runner = recordingRunner([1, 1]);
    expect(() => registerTermsVersion(argsOf([`--body-file=${bodyFileWith("施行日は2026年12月1日です。")}`, "--target=production"]), runner.run)).not.toThrow();
    expect(() => registerTermsVersion(argsOf([`--body-file=${bodyFileWith("施行日は[施行日]です。")}`]), runner.run)).not.toThrow();
    expect(runner.calls).toHaveLength(2);
    expect(runner.calls[0].args).toContain("--remote");
    expect(runner.calls[1].args).toContain("--local");
  });

  it.each([
    { kind: "terms-of-service", placeholder: "[施行日]" },
    { kind: "privacy-policy", placeholder: "[施行日]" },
    { kind: "privacy-policy", placeholder: "[各サービスの外部送信先の一覧]" },
    { kind: "specified-commercial-transactions", placeholder: "[各サービスの動作環境]" },
  ])("D5 rejects an unfilled square-bracket placeholder $placeholder for $kind and names it in the error", ({ kind, placeholder }) => {
    const runner = recordingRunner([1]);
    const bodyFile = bodyFileWith(`本文 ${placeholder}`);

    expect(() =>
      registerTermsVersion(
        [`--kind=${kind}`, "--name=2026-12", "--effective-at=2026-12-01T00:00:00.000Z", `--body-file=${bodyFile}`, "--target=production"],
        runner.run,
      ),
    ).toThrow(placeholder);
    expect(runner.calls).toHaveLength(0);
  });

  it("D5 accepts a terms body without a square-bracket placeholder", () => {
    const runner = recordingRunner([1]);
    const bodyFile = bodyFileWith("施行日は2026年12月1日です。外部送信先と動作環境を記載しています。");

    expect(() => registerTermsVersion(argsOf([`--body-file=${bodyFile}`]), runner.run)).not.toThrow();
    expect(runner.calls).toHaveLength(1);
  });

  it("C2 fails instead of reporting success when wrangler does not confirm the write", () => {
    const run = () => JSON.stringify([{ results: [], success: true }]);
    expect(() => registerTermsVersion(argsOf([`--body-file=${bodyFileWith("body")}`]), run)).toThrow(/could not confirm/);
  });

  it("C3 stores a future effective version as given, so the current response excludes it until its effective time", () => {
    const runner = recordingRunner([1]);
    registerTermsVersion(
      ["--kind=specified-commercial-transactions", "--name=future", "--effective-at=2099-01-01T00:00:00.000Z", `--body-file=${bodyFileWith("future body")}`],
      runner.run,
    );
    expect(runner.calls[0].sql).toContain("'2099-01-01T00:00:00.000Z'");
  });
});
