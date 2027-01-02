import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { UserIssueDialogView } from "./UserIssueDialogView";

const handlers = {
  onNameChange: () => undefined,
  onEmailChange: () => undefined,
  onOrganizationChange: () => undefined,
  onRoleChange: () => undefined,
  onSubmit: () => undefined,
  onClose: () => undefined,
};

describe("UserIssueDialogView", () => {
  it("disables issuing when no role can be chosen", () => {
    render(
      <UserIssueDialogView
        name=""
        email=""
        organizationId={null}
        roleId={null}
        roles={[]}
        organizations={[]}
        errorMessage={null}
        issued={null}
        {...handlers}
      />,
    );

    expect(screen.getByRole("button", { name: "発行" }).hasAttribute("disabled")).toBe(true);
    expect(screen.getByRole("option", { name: "選択できるロールはありません" })).toBeTruthy();
  });

  it("shows the initial password once in the issued state", () => {
    render(
      <UserIssueDialogView
        name=""
        email=""
        organizationId={null}
        roleId={null}
        roles={[]}
        organizations={[]}
        errorMessage={null}
        issued={{ userId: "user-1", name: "架空太郎", email: "staff@example.com", initialPassword: "example-initial-password" }}
        {...handlers}
      />,
    );

    expect(screen.getByText("example-initial-password")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "発行" })).toBeNull();
  });
});
