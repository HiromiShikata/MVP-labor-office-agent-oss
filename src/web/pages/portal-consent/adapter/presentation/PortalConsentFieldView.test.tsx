import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PortalConsentFieldView } from "./PortalConsentFieldView";

const notice = {
  purpose: "利用目的は、労務相談への回答案と入退社等の手続き案の作成、期限の管理、回答の品質の確認です。",
  answerReview: "回答案は AI が作り、社会保険労務士が内容を確かめてから返信します。",
  processing: "入力した内容は Cloudflare Workers AI で処理され、AI の学習には使われません。",
  retention: "必要な期間だけ保存し、不要となったデータは削除します。",
  consent: "個人データを入力して送信する前に、内容を確認し同意してください。",
};

describe("PortalConsentFieldView", () => {
  it("renders the five consent sentences in order", () => {
    const { container } = render(<PortalConsentFieldView notice={notice} />);
    const sentences = Array.from(container.querySelectorAll("p")).map((paragraph) => paragraph.textContent);
    expect(sentences).toEqual([notice.purpose, notice.answerReview, notice.processing, notice.retention, notice.consent]);
  });

  it("renders nothing when no notice has been requested", () => {
    const { container } = render(<PortalConsentFieldView notice={null} />);
    expect(container.innerHTML).toBe("");
  });
});
