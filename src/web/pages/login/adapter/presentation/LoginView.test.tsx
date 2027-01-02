import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { LoginView } from "./LoginView";

describe("LoginView", () => {
  it("shows the failure message as an alert and submits the form", () => {
    const onSubmit = vi.fn();
    render(
      <LoginView
        email="user@example.com"
        password="x"
        errorMessage="メールアドレスかパスワードが正しくありません"
        submitting={false}
        onEmailChange={() => undefined}
        onPasswordChange={() => undefined}
        onSubmit={onSubmit}
      />,
    );

    expect(screen.getByRole("alert").textContent).toBe("メールアドレスかパスワードが正しくありません");
    fireEvent.click(screen.getByRole("button", { name: "ログイン" }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });
});
