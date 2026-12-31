import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { OrganizationAccessView } from "./OrganizationAccessView";

describe("OrganizationAccessView", () => {
  it("removes a viewable organization and disables adding until one is chosen", () => {
    const onRemoveOrganization = vi.fn();
    render(
      <OrganizationAccessView
        users={[{ id: "user-1", name: "架空太郎", email: "owner@example.com" }]}
        selectedUserId="user-1"
        viewableOrganizations={[{ id: "org-1", kind: "department", name: "総務", clientId: null, memberUserIds: [], viewerUserIds: ["user-1"] }]}
        addableOrganizations={[]}
        affiliationNames={[]}
        addingOrganizationId={null}
        loading={false}
        failed={false}
        onSelectUser={() => undefined}
        onAddingOrganizationChange={() => undefined}
        onAddOrganization={() => undefined}
        onRemoveOrganization={onRemoveOrganization}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "外す" }));
    expect(onRemoveOrganization).toHaveBeenCalledWith("org-1");
    expect((screen.getByRole("button", { name: "組織を追加" }) as HTMLButtonElement).disabled).toBe(true);
  });
});
