import { describe, expect, it } from "vitest";
import { destinationAfterLogin, loginFailureMessage } from "./login";

describe("login domain", () => {
  it.each([
    { role: "SuperAdmin" as const, destination: "/manage/tenants" },
    { role: "Owner" as const, destination: "/manage/users" },
    { role: null, destination: "/" },
  ])("sends role $role to $destination", ({ role, destination }) => {
    expect(destinationAfterLogin(role)).toBe(destination);
  });

  it.each([
    { failure: "invalid-credentials" as const, message: "メールアドレスかパスワードが正しくありません" },
    { failure: "failed" as const, message: "ログインできません。時間をおいて、もう一度お試しください" },
  ])("shows the message for $failure", ({ failure, message }) => {
    expect(loginFailureMessage(failure)).toBe(message);
  });
});
