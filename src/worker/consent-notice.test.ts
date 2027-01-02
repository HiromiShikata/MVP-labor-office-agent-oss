import { describe, expect, it } from "vitest";
import app from "./index";

const environment = { BASIC_AUTH_USERNAME: "office", BASIC_AUTH_PASSWORD: "secret" } as never;
const fetchNotice = async () =>
  (await app.request("/api/notice", { headers: { authorization: `Basic ${btoa("office:secret")}` } }, environment)).json() as Promise<Record<string, string>>;

describe("consent notice shown before a client sends personal data", () => {
  it("is version v4 so that clients who consented to v3 are asked again", async () => {
    expect((await fetchNotice()).noticeVersion).toBe("v4");
  });

  it("carries exactly the five consent sentences, in order, and no development wording", async () => {
    const notice = await fetchNotice();
    expect(Object.keys(notice).sort()).toEqual(["answerReview", "consent", "noticeVersion", "processing", "purpose", "retention"]);
    expect([notice.purpose, notice.answerReview, notice.processing, notice.retention, notice.consent]).toEqual([
      "利用目的は、労務相談への回答案と入退社等の手続き案の作成、期限の管理、回答の品質の確認です。",
      "回答案は AI が作り、社会保険労務士が内容を確かめてから返信します。",
      "入力した内容は Cloudflare Workers AI で処理され、AI の学習には使われません。",
      "必要な期間だけ保存し、不要となったデータは削除します。",
      "個人データを入力して送信する前に、内容を確認し同意してください。",
    ]);
    const text = JSON.stringify(notice);
    expect(text).not.toContain("この試作");
    expect(text).not.toContain("架空");
  });
});
