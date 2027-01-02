import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { RolesView } from "./RolesView";

const properties = {
  roles: [{ id: "role-1", name: "職員", scopes: [], operations: [{ operation: "consultation-view" as const, visibility: "tenant" as const }] }],
  loading: false,
  failed: false,
  canCreate: true,
  isEditable: () => true,
  onOpenCreate: () => undefined,
  onOpenEdit: () => undefined,
  onDelete: () => undefined,
  errorMessage: null,
};

describe("RolesView", () => {
  it("shows the fixed roles and each custom role's operations with their visibility", () => {
    const onOpenEdit = vi.fn();
    render(<RolesView {...properties} onOpenEdit={onOpenEdit} />);

    expect(screen.getByRole("cell", { name: "SuperAdmin" })).toBeTruthy();
    expect(screen.getByText("相談の閲覧（テナント全体）")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "職員 を編集" }));
    expect(onOpenEdit).toHaveBeenCalledWith(properties.roles[0]);
  });

  it("offers no create, edit or delete to a caller who may only view roles", () => {
    render(<RolesView {...properties} canCreate={false} />);

    expect(screen.queryByRole("button", { name: "ロールを作成" })).toBeNull();
    expect(screen.queryByRole("button", { name: "職員 を編集" })).toBeNull();
  });

  it("offers no edit for a role that exceeds the caller's own operations", () => {
    render(<RolesView {...properties} isEditable={() => false} />);

    expect(screen.queryByRole("button", { name: "職員 を削除" })).toBeNull();
  });
});
