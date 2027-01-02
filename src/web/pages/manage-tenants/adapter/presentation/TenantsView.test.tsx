import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { TenantsView } from "./TenantsView";

describe("TenantsView", () => {
  it("lists tenants with their owner email", () => {
    render(
      <TenantsView
        tenants={[{ id: "tenant-1", name: "架空事務所株式会社", ownerEmail: "owner@example.com", createdAt: "2026-12-26T00:00:00Z" }]}
        loading={false}
        failed={false}
        onOpenCreate={() => undefined}
      />,
    );

    expect(screen.getByRole("cell", { name: "架空事務所株式会社" })).toBeTruthy();
    expect(screen.getByRole("cell", { name: "owner@example.com" })).toBeTruthy();
  });
});
