import { describe, expect, it } from "vitest";
import { tenantInputErrorMessage, validateTenantInput } from "./tenant";

describe("validateTenantInput", () => {
  it.each([
    { input: { name: "架空事務所株式会社", ownerName: "架空太郎", ownerEmail: "owner@example.com" }, error: null },
    { input: { name: "架空事務所株式会社", ownerName: " ", ownerEmail: "owner@example.com" }, error: "owner-name-required" },
    { input: { name: "  ", ownerName: "架空太郎", ownerEmail: "owner@example.com" }, error: "name-required" },
    { input: { name: "事務所", ownerName: "架空太郎", ownerEmail: "not-an-email" }, error: "owner-email-invalid" },
    { input: { name: "事務所", ownerName: "架空太郎", ownerEmail: "" }, error: "owner-email-invalid" },
  ])("returns $error for $input", ({ input, error }) => {
    expect(validateTenantInput(input)).toBe(error);
  });

  it("maps every error to a message", () => {
    expect(tenantInputErrorMessage("name-required")).toBe("事務所名を入力してください");
    expect(tenantInputErrorMessage("owner-email-invalid")).toBe("Owner のメールアドレスを正しく入力してください");
  });
});
