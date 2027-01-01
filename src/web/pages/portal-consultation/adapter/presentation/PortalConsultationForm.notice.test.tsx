import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PortalConsultationForm } from "./PortalConsultationView";

const notice = {
  purpose: "利用目的は、労務相談への回答案と入退社等の手続き案の作成、期限の管理、回答の品質の確認です。",
  answerReview: "回答案は AI が作り、社会保険労務士が内容を確かめてから返信します。",
  processing: "入力した内容は Cloudflare Workers AI で処理され、AI の学習には使われません。",
  retention: "利用目的に必要な期間保存し、不要となったデータは削除します。",
  consent: "個人データを入力して送信する前に、内容を確認し同意してください。",
  noticeVersion: "v4",
};

describe("PortalConsultationForm consent notice", () => {
  it("shows each part of the notice once and no development wording", () => {
    const { container } = render(<PortalConsultationForm onSubmit={() => undefined} onConsentError={() => undefined} notice={notice} />);
    const text = container.textContent ?? "";
    for (const sentence of [notice.purpose, notice.answerReview, notice.processing, notice.retention, notice.consent]) {
      expect(text.split(sentence).length - 1).toBe(1);
    }
    expect(text).not.toContain("この試作");
    expect(text).not.toContain("架空");
    expect(screen.getByLabelText("利用目的への同意")).toBeTruthy();
  });
});
