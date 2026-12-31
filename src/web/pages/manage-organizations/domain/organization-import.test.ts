import { describe, expect, it } from "vitest";
import { organizationImportErrorLabel } from "./organization-import";

describe("organizationImportErrorLabel", () => {
  it.each([
    { code: "column_count_mismatch", label: "項目数が見出しと合いません" },
    { code: "name_required", label: "名前がありません" },
    { code: "name_too_long", label: "名前が長すぎます" },
    { code: "duplicate_department_name", label: "同じ名前の所属組織があります" },
    { code: "client_not_found", label: "顧問先が見つかりません" },
    { code: "client_ambiguous", label: "同じ名前の顧問先が複数あります" },
    { code: "client_already_organized", label: "この顧問先はすでに組織に追加されています" },
    { code: "duplicate_client_in_file", label: "同じ顧問先がファイル内にあります" },
    { code: "invalid_kind", label: "種類は department か client にしてください" },
  ])("labels $code as $label", ({ code, label }) => {
    expect(organizationImportErrorLabel(code)).toBe(label);
  });
});
