import { describe, expect, it } from "vitest";
import { userImportErrorLabel } from "./user-import";

describe("userImportErrorLabel", () => {
  it.each([
    { code: "column_count_mismatch", label: "項目数が見出しと合いません" },
    { code: "name_required", label: "氏名がありません" },
    { code: "name_too_long", label: "氏名が長すぎます" },
    { code: "invalid_email", label: "メールアドレスの形式が正しくありません" },
    { code: "duplicate_email_in_file", label: "同じメールアドレスがファイル内にあります" },
    { code: "email_taken", label: "このメールアドレスは登録済みです" },
    { code: "role_not_found", label: "ロールが見つかりません" },
    { code: "organization_not_found", label: "所属組織が見つかりません" },
  ])("labels $code as $label", ({ code, label }) => {
    expect(userImportErrorLabel(code)).toBe(label);
  });
});
