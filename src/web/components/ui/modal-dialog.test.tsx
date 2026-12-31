import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ModalDialog } from "./modal-dialog";

describe("ModalDialog", () => {
  it("names the dialog by its title and calls onClose from the close button", () => {
    const onClose = vi.fn();
    render(
      <ModalDialog title="テナントを登録" onClose={onClose}>
        <p>本文</p>
      </ModalDialog>,
    );

    expect(screen.getByRole("dialog", { name: "テナントを登録" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "閉じる" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
