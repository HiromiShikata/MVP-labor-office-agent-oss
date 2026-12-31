import { expect, test } from "@playwright/test";

test("disabled screens show only the pre-release notice", async ({ page }) => {
  const principalRequests: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === "/api/me") principalRequests.push(request.url());
  });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "公開前です" })).toBeVisible();
  await expect(page.getByRole("navigation")).toHaveCount(0);
  await expect(page.getByRole("table")).toHaveCount(0);
  expect(principalRequests).toHaveLength(0);
});
