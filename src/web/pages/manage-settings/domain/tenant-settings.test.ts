import { describe, expect, it } from "vitest";
import { consultationAutoAnswerLabel, validateTenantSettingsInput } from "./tenant-settings";

describe("consultationAutoAnswerLabel", () => {
  it.each([
    { value: "unset", label: "未設定" },
    { value: "enabled", label: "有効" },
    { value: "disabled", label: "無効" },
  ] as const)("labels $value as $label", ({ value, label }) => {
    expect(consultationAutoAnswerLabel(value)).toBe(label);
  });
});

describe("validateTenantSettingsInput", () => {
  it.each([
    {
      name: "accepts an office name with an empty notification email",
      input: { officeName: "架空事務所株式会社", notificationEmail: "", consultationAutoAnswer: "unset" as const },
      message: null,
    },
    {
      name: "accepts a valid notification email",
      input: { officeName: "架空事務所株式会社", notificationEmail: "office@example.com", consultationAutoAnswer: "enabled" as const },
      message: null,
    },
    {
      name: "rejects a blank office name",
      input: { officeName: "   ", notificationEmail: "", consultationAutoAnswer: "unset" as const },
      message: "事務所名を入力してください",
    },
    {
      name: "rejects an office name longer than 64 characters",
      input: { officeName: "a".repeat(65), notificationEmail: "", consultationAutoAnswer: "unset" as const },
      message: "事務所名は64文字以内で入力してください",
    },
    {
      name: "rejects a notification email without an at sign",
      input: { officeName: "架空事務所株式会社", notificationEmail: "not-an-email", consultationAutoAnswer: "unset" as const },
      message: "通知先メールアドレスの形式が正しくありません",
    },
  ])("$name", ({ input, message }) => {
    expect(validateTenantSettingsInput(input)).toBe(message);
  });
});
