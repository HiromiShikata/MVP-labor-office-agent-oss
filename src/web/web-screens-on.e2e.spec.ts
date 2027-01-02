import { expect, type Locator, type Page, test } from "@playwright/test";

const question = "年次有給休暇はどのような場合に、何日与えなければならないのでしょうか？";
const procedure = "健康保険・厚生年金 資格取得届";
const APPROVED_CONSULTATION_DETAIL_1280_TABS_Y_FROM_PNG = 217;
const APPROVED_PROCEDURES_LIST_400_HEADER_TEXT_LEFTS_FROM_PNG = [26, 72, 298] as const;
const APPROVED_PROCEDURES_LIST_1280_HEADER_TEXT_LEFTS_FROM_PNG = [290, 351, 648, 922, 1045] as const;
const APPROVED_PNG_GLYPH_SIDE_BEARING_TOLERANCE = 1;

async function respond(page: Page, path: string, action: () => Promise<unknown>) {
  const responsePromise = page.waitForResponse((response) => new URL(response.url()).pathname === path && response.request().method() === "GET");
  await action();
  const response = await responsePromise;
  if (response.status() !== 200) throw new Error(`${path}: HTTP ${response.status()} ${(await response.text()).slice(0, 500)}`);
}

async function boundingBoxOf(locator: Locator): Promise<{ x: number; y: number; width: number; height: number }> {
  const box = await locator.boundingBox();
  if (box === null) throw new Error("element has no bounding box");
  return box;
}

for (const role of ["office", "client"] as const) {
  test.describe(role, () => {
    test.use({ httpCredentials: { username: `e2e-${role}`, password: `e2e-${role}-password` } });
    test.beforeEach(async ({ page }) => {
      await respond(page, "/api/consultations", () => page.goto("/"));
    });
    test("opens a consultation", async ({ page }) => {
      if (role === "office") {
        await page.setViewportSize({ width: 390, height: 844 });
        const consultationTable = page.getByRole("table");
        const consultationTableContainer = consultationTable.locator("xpath=..");
        const statusHeader = consultationTable.getByRole("columnheader", { name: "状態" });
        const stoppedReason = page.getByTestId("reason-badge").filter({ hasText: "AI の利用上限のため停止" }).first();
        await expect(stoppedReason).toBeVisible();
        await expect(async () => {
          const container = await boundingBoxOf(consultationTableContainer);
          const status = await boundingBoxOf(statusHeader);
          const reason = await boundingBoxOf(stoppedReason);
          expect(container).not.toBeNull();
          expect(status).not.toBeNull();
          expect(reason).not.toBeNull();
          expect(status?.x).toBeGreaterThanOrEqual(container?.x ?? Number.POSITIVE_INFINITY);
          expect((status?.x ?? Number.POSITIVE_INFINITY) + (status?.width ?? Number.NEGATIVE_INFINITY)).toBeLessThanOrEqual(
            (container?.x ?? Number.NEGATIVE_INFINITY) + (container?.width ?? Number.NEGATIVE_INFINITY),
          );
          expect(reason?.x).toBeGreaterThanOrEqual(container?.x ?? Number.POSITIVE_INFINITY);
          expect((reason?.x ?? Number.POSITIVE_INFINITY) + (reason?.width ?? Number.NEGATIVE_INFINITY)).toBeLessThanOrEqual(
            (container?.x ?? Number.NEGATIVE_INFINITY) + (container?.width ?? Number.NEGATIVE_INFINITY),
          );
        }).toPass();
        await page.setViewportSize({ width: 1280, height: 720 });
        await respond(page, "/api/clients", () => page.getByRole("navigation").getByRole("link", { name: "顧問先" }).click());
        await page.setViewportSize({ width: 390, height: 844 });
        const clientsHeading = page.getByRole("heading", { name: "顧問先" });
        await expect(clientsHeading).toBeVisible();
        await expect(async () => {
          const box = await boundingBoxOf(clientsHeading);
          const lineHeight = await clientsHeading.evaluate((element) => Number.parseFloat(getComputedStyle(element).lineHeight));
          expect(box).not.toBeNull();
          expect(box?.height).toBeLessThanOrEqual(lineHeight * 1.2);
        }).toPass();
        for (const label of ["顧問先情報のアップロード", "顧問先を追加"]) {
          const button = page.getByRole("button", { name: label });
          await expect(button).toBeVisible();
          await expect(button).toHaveJSProperty("scrollWidth", await button.evaluate((element) => element.clientWidth));
          await expect(async () => {
            const box = await boundingBoxOf(button);
            expect(box).not.toBeNull();
            expect(box?.x).toBeGreaterThanOrEqual(0);
            expect((box?.x ?? Number.POSITIVE_INFINITY) + (box?.width ?? Number.POSITIVE_INFINITY)).toBeLessThanOrEqual(390);
          }).toPass();
        }
        await page.setViewportSize({ width: 1280, height: 720 });
        await respond(page, "/api/consultations", () => page.getByRole("navigation").getByRole("link", { name: "相談" }).click());
      }
      await respond(page, "/api/consultations/e2e-consultation", () => page.getByRole("link", { name: question }).click());
      await expect(page.getByRole("heading", { name: question })).toBeVisible();
    });
    test("opens a procedure", async ({ page }) => {
      await respond(page, "/api/procedures", () => page.getByRole("navigation").getByRole("link", { name: "手続き" }).click());
      if (role === "office") {
        await expect(page.getByText("0 件選択中")).toBeVisible();
        await page.getByRole("checkbox", { name: `${procedure}を選択` }).check();
        await expect(page.getByText("1 件選択中")).toBeVisible();
      }
      await respond(page, "/api/procedures/e2e-procedure", () => page.getByRole("link", { name: procedure }).click());
      await expect(page.getByRole("heading", { name: role === "office" ? procedure : "進み具合" })).toBeVisible();
    });
    if (role === "office") {
      test("opens a client", async ({ page }) => {
        await respond(page, "/api/clients", () => page.getByRole("navigation").getByRole("link", { name: "顧問先" }).click());
        await respond(page, "/api/clients/e2e-sample-client", () => page.getByRole("link", { name: "架空商事株式会社" }).click());
        await expect(page.getByRole("heading", { name: "架空商事株式会社" })).toBeVisible();
      });
      test("opens grant candidates", async ({ page }) => {
        await respond(page, "/api/grant-candidates", () => page.getByRole("navigation").getByRole("link", { name: "助成金候補" }).click());
        await expect(page.getByRole("heading", { name: "助成金候補" })).toBeVisible();
      });
      test("searches legal evidence", async ({ page }) => {
        await respond(page, "/api/evidence", () => page.getByRole("navigation").getByRole("link", { name: "根拠" }).click());
        await page.getByLabel("根拠を検索").fill("労働基準法");
        await page
          .getByRole("button", { name: /労働基準法/ })
          .first()
          .click();
        await expect(page.getByRole("heading", { name: /労働基準法/ }).last()).toBeVisible();
      });
    } else {
      test("opens employees", async ({ page }) => {
        await respond(page, "/api/employees", () => page.getByRole("navigation").getByRole("link", { name: "従業員" }).click());
        await expect(page.getByText("従業員はありません。最初の従業員を登録してください")).toBeVisible();
      });
    }
  });
}

async function openCollection(page: Page, label: string) {
  if ((await page.viewportSize())?.width === 400) {
    await page.getByRole("button", { name: "メニュー" }).click();
    await page.getByRole("dialog").getByRole("link", { name: label }).click();
    return;
  }
  await page.getByRole("navigation").getByRole("link", { name: label }).click();
}

async function getTextLeft(locator: Locator) {
  return locator.evaluate((element) => {
    const textNode = Array.from(element.childNodes).find((node) => node.nodeType === Node.TEXT_NODE);
    if (!textNode) throw new Error("Column header text is unavailable");
    const range = document.createRange();
    range.selectNodeContents(textNode);
    return range.getBoundingClientRect().left;
  });
}

test.describe("approved screen geometry", () => {
  for (const width of [1280, 400]) {
    test.describe(`${width}px`, () => {
      test.use({ viewport: { width, height: 900 }, httpCredentials: { username: "e2e-office", password: "e2e-office-password" } });

      test("keeps consultation detail content at the approved vertical position", async ({ page }) => {
        await respond(page, "/api/consultations", () => page.goto("/"));
        await expect(page.getByRole("link", { name: "年次有給休暇はどのような場合に、何日与えなければならないのでしょうか？" })).toBeVisible();
        await respond(page, "/api/consultations/e2e-consultation", () =>
          page.getByRole("link", { name: "年次有給休暇はどのような場合に、何日与えなければならないのでしょうか？" }).click(),
        );
        await expect(page.getByTestId("detail-header")).toBeVisible();
        const header = await boundingBoxOf(page.getByTestId("detail-header"));
        const tabs = await boundingBoxOf(page.getByRole("tablist"));
        expect(header).not.toBeNull();
        expect(tabs).not.toBeNull();
        if (width === 1280) {
          expect(tabs.y).toBe(APPROVED_CONSULTATION_DETAIL_1280_TABS_Y_FROM_PNG);
        } else {
          const h1 = page.getByTestId("detail-header").locator("h1");
          const badgeRow = page.getByTestId("detail-header").locator("h1 + div");
          const h1Box = await boundingBoxOf(h1);
          const badgeRowBox = await boundingBoxOf(badgeRow);
          expect(h1Box).not.toBeNull();
          expect(badgeRowBox).not.toBeNull();
          expect(badgeRowBox.height).toBe(21);
          expect(tabs.y - header.y - h1Box.height - badgeRowBox.height).toBe(80);
        }
      });

      test("keeps the procedures table columns and row content at the approved positions", async ({ page }) => {
        await page.goto("/");
        await openCollection(page, "手続き");
        const table = page.locator("table");
        await expect(table).toBeVisible();
        const tableBox = await boundingBoxOf(table);
        const firstRow = table.locator("tbody tr").first();
        const firstRowBox = await boundingBoxOf(firstRow);
        expect(tableBox).not.toBeNull();
        expect(firstRowBox).not.toBeNull();
        if (width === 400) {
          const procedureLink = firstRow.getByRole("link");
          const deadlineHeader = page.getByRole("columnheader", { name: "期限" });
          const procedureBox = await boundingBoxOf(procedureLink);
          const deadlineBox = await boundingBoxOf(deadlineHeader);
          expect(procedureBox).not.toBeNull();
          expect(deadlineBox).not.toBeNull();
          const headerLefts = await Promise.all(["選択", "手続き", "期限"].map((name) => getTextLeft(page.getByRole("columnheader", { name, exact: true }))));
          for (const [actual, expected] of headerLefts.map(
            (actual, index) => [actual, APPROVED_PROCEDURES_LIST_400_HEADER_TEXT_LEFTS_FROM_PNG[index]] as const,
          )) {
            expect(Math.abs(actual - expected)).toBeLessThanOrEqual(APPROVED_PNG_GLYPH_SIDE_BEARING_TOLERANCE);
          }
          expect(procedureBox.x - tableBox.x).toBe(54);
          expect(deadlineBox.x - tableBox.x).toBe(272);
        } else {
          const clientCell = firstRow.locator("td").nth(2);
          const statusCell = firstRow.locator("td").nth(4);
          const clientLine = clientCell.locator("div").first();
          const clientLineBox = await boundingBoxOf(clientLine);
          const statusBox = await boundingBoxOf(statusCell);
          expect(clientLineBox).not.toBeNull();
          expect(statusBox).not.toBeNull();
          const headerLefts = await Promise.all(
            ["選択", "手続き", "顧問先 / 対象者", "期限", "状態"].map((name) => getTextLeft(page.getByRole("columnheader", { name, exact: true }))),
          );
          for (const [actual, expected] of headerLefts.map(
            (actual, index) => [actual, APPROVED_PROCEDURES_LIST_1280_HEADER_TEXT_LEFTS_FROM_PNG[index]] as const,
          )) {
            expect(Math.abs(actual - expected)).toBeLessThanOrEqual(APPROVED_PNG_GLYPH_SIDE_BEARING_TOLERANCE);
          }
          expect(clientLineBox.y - firstRowBox.y).toBe(18.75);
          expect(statusBox.x - tableBox.x).toBe(755);
        }
      });

      if (width === 400) {
        test("keeps the first consultation status pill at the approved horizontal position", async ({ page }) => {
          await respond(page, "/api/consultations", () => page.goto("/"));
          const statusPill = page.getByTestId("row").first().getByText("確認待ち", { exact: true }).locator("..");
          await expect(statusPill).toBeVisible();
          const statusPillBox = await boundingBoxOf(statusPill);
          expect(statusPillBox).not.toBeNull();
          expect(statusPillBox.x).toBeCloseTo(295, 0);
          expect(statusPillBox.x + statusPillBox.width).toBeCloseTo(377, 0);
        });
      }
    });
  }

  for (const width of [1280, 400]) {
    test.describe(`portal ${width}px`, () => {
      test.use({ viewport: { width, height: 900 }, httpCredentials: { username: "e2e-client", password: "e2e-client-password" } });

      test("keeps portal consultation content at the approved vertical position", async ({ page }) => {
        await respond(page, "/api/consultations", () => page.goto("/"));
        await expect(page.getByRole("link", { name: "年次有給休暇はどのような場合に、何日与えなければならないのでしょうか？" })).toBeVisible();
        await respond(page, "/api/consultations/e2e-consultation", () =>
          page.getByRole("link", { name: "年次有給休暇はどのような場合に、何日与えなければならないのでしょうか？" }).click(),
        );
        const header = page.locator("main > div > div.leading-5 > header");
        const breadcrumb = page.getByRole("navigation", { name: "パンくず" });
        const h1 = header.locator("h1");
        const question = page.getByRole("heading", { name: "質問" }).locator("..");
        await expect(header).toBeVisible();
        await expect(breadcrumb).toBeVisible();
        await expect(h1).toBeVisible();
        await expect(question).toBeVisible();
        const headerBox = await boundingBoxOf(header);
        const breadcrumbBox = await boundingBoxOf(breadcrumb);
        const h1Box = await boundingBoxOf(h1);
        const questionBox = await boundingBoxOf(question);
        expect(headerBox).not.toBeNull();
        expect(breadcrumbBox).not.toBeNull();
        expect(h1Box).not.toBeNull();
        expect(questionBox).not.toBeNull();
        expect(questionBox.y - breadcrumbBox.height - h1Box.height).toBe(width === 1280 ? 165 : 157);
      });
    });
  }
});
