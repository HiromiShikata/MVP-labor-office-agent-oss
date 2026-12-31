import { describe, expect, it } from "vitest";
import { isRoleOperation, ROLE_OPERATION_VISIBILITIES, ROLE_OPERATIONS } from "./role-operation";

describe("role operations", () => {
  it("defines the thirteen operation codes in contract order", () => {
    expect(ROLE_OPERATIONS).toEqual([
      "consultation-view",
      "answer-draft-edit",
      "answer-approve-reply",
      "procedure-draft-edit",
      "procedure-approve",
      "client-and-employee-register",
      "evidence-register",
      "subsidy-candidate-view-update",
      "ai-usage-record-view",
      "user-manage",
      "organization-manage",
      "role-manage",
      "data-upload",
    ]);
    expect(ROLE_OPERATION_VISIBILITIES).toEqual(["tenant", "viewable-organizations"]);
  });

  it.each([
    ["consultation-view", true],
    ["data-upload", true],
    ["unknown-operation", false],
    ["", false],
  ])("recognizes %s as %s", (value, expected) => {
    expect(isRoleOperation(value)).toBe(expected);
  });
});
