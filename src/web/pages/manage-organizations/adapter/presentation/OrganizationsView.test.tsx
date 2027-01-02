import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { OrganizationsView } from "./OrganizationsView";

describe("OrganizationsView", () => {
  it("marks the selected group and lists its organizations", () => {
    render(
      <OrganizationsView
        group="client"
        organizations={[{ id: "org-2", kind: "client", name: "株式会社A", clientId: "client-a", memberUserIds: [], viewerUserIds: ["user-1"] }]}
        loading={false}
        failed={false}
        onOpenCreate={() => undefined}
        onOpenUpload={() => undefined}
      />,
    );

    expect(screen.getByRole("link", { name: "顧問先" }).getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("cell", { name: "株式会社A" })).toBeTruthy();
  });
});
