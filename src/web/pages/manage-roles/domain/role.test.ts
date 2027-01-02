import { describe, expect, it } from "vitest";
import { grantsOfSelection, roleInputErrorMessage, roleSummary, selectionOfRole, validateRoleInput } from "./role";

describe("validateRoleInput", () => {
  it.each([
    { name: "職員", operations: [{ operation: "consultation-view", visibility: "tenant" } as const], error: null },
    { name: " ", operations: [{ operation: "consultation-view", visibility: "tenant" } as const], error: "name-required" },
    { name: "職員", operations: [], error: "operation-required" },
  ])("returns $error", ({ name, operations, error }) => {
    expect(validateRoleInput({ name, scopes: [], operations })).toBe(error);
  });

  it("gives a message for each error", () => {
    expect(roleInputErrorMessage("operation-required")).toBe("操作を一つ以上選択してください");
  });
});

describe("role selection", () => {
  it("reads stored visibilities and treats a legacy scope as tenant wide", () => {
    const selection = selectionOfRole({
      id: "role-1",
      name: "職員",
      scopes: ["procedure"],
      operations: [{ operation: "consultation-view", visibility: "viewable-organizations" }],
    });

    expect(grantsOfSelection(selection)).toEqual([
      { operation: "consultation-view", visibility: "viewable-organizations" },
      { operation: "procedure-draft-edit", visibility: "tenant" },
      { operation: "procedure-approve", visibility: "tenant" },
    ]);
  });

  it("summarizes each operation with its visibility", () => {
    expect(roleSummary({ id: "r", name: "n", scopes: [], operations: [{ operation: "user-manage", visibility: "tenant" }] })).toEqual([
      "ユーザーの管理（テナント全体）",
    ]);
  });
});
