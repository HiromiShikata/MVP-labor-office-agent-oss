import { describe, expect, it } from "vitest";
import app from "./index";

const environment = { BASIC_AUTH_USERNAME: "office", BASIC_AUTH_PASSWORD: "secret" } as never;
const fetchNotice = async () =>
  (await app.request("/api/notice", { headers: { authorization: `Basic ${btoa("office:secret")}` } }, environment)).json() as Promise<Record<string, string>>;

describe("consent notice for client consultations", () => {
  it("is version v4, so that clients who consented to v3 are asked again", async () => {
    expect((await fetchNotice()).noticeVersion).toBe("v4");
  });

  it("does not show development wording to clients", async () => {
    const text = JSON.stringify(await fetchNotice());
    expect(text).not.toContain("この試作");
    expect(text).not.toContain("架空");
  });

  it("states the purpose once", async () => {
    const notice = await fetchNotice();
    const purposeCount = Object.values(notice).filter((value) => value.includes("入退社等の手続き案の作成")).length;
    expect(purposeCount).toBe(1);
    expect(JSON.stringify(notice).split("利用目的").length - 1).toBe(1);
  });

  it("says the answer is drafted by AI and checked by a social insurance labor consultant before it is returned", async () => {
    expect(JSON.stringify(await fetchNotice())).toMatch(/AI[^。]*作り[^。]*社会保険労務士[^。]*確か/);
  });

  it("says the input is processed by Cloudflare Workers AI and not used to train AI, and that data is deleted when no longer needed", async () => {
    const text = JSON.stringify(await fetchNotice());
    expect(text).toContain("Cloudflare Workers AI");
    expect(text).toMatch(/学習[^。]*使われません/);
    expect(text).toContain("不要");
    expect(text).toContain("削除");
  });
});
