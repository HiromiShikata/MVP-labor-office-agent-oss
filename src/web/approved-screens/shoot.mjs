import { mkdir } from "node:fs/promises";
import { chromium } from "@playwright/test";

const out = process.env.OUT + "/shots";
await mkdir(out, { recursive: true });
const office = "Basic " + Buffer.from(`local-office:${process.env.LOCAL_OFFICE_PASSWORD}`).toString("base64");
const client = "Basic " + Buffer.from(`local-client:${process.env.LOCAL_CLIENT_PASSWORD}`).toString("base64");
const pages = [
  ["01-consultations-list", "/admin/consultations", "正社員の解雇に向けた対応", "office"],
  ["02-consultation-pending", "/admin/consultations/consult-dismissal", "正社員の解雇に向けた対応", "office"],
  ["03-consultation-auto", "/admin/consultations/consult-holiday", "週3日勤務のパートの有給休暇", "office"],
  ["04-procedures-list", "/admin/procedures", "健康保険・厚生年金 資格取得届", "office"],
  ["05-procedure-detail", "/admin/procedures/proc-admin?clientId=c01", "佐倉 みのり", "office"],
  ["06-clients-list", "/admin/clients", "あおば精機株式会社", "office"],
  ["07-client-detail", "/admin/clients/c01", "あおば精機株式会社", "office"],
  ["08-subsidies", "/admin/subsidies", "キャリアアップ助成金", "office"],
  ["09-evidence", "/admin/evidence", "労働基準法 第32条", "office"],
  ["10-portal-consultations", "/portal/consultations/auto-02?clientId=c02", "週3日勤務のパートの有給休暇", "client"],
  ["11-portal-employees", "/portal/employees", "佐倉 みのり", "client"],
  ["12-portal-procedures", "/portal/procedures/proc-qual?clientId=c01", "佐倉 みのり", "client"],
];
const b = await chromium.launch({ headless: true, executablePath: process.env.BROWSER, args: process.env.ARG ? [process.env.ARG] : [] });
const runWidth = async (width, selectedPages) => {
  const ctx = await b.newContext({ viewport: { width, height: 900 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  await page.clock.install({ time: new Date("2027-01-15T03:00:00.000Z") });
  for (const [base, route, needle, who] of selectedPages) {
    await page.setViewportSize({ width, height: 900 });
    const auth =
      who === "office"
        ? office
        : base === "10-portal-consultations"
          ? "Basic " + Buffer.from(`local-consult:${process.env.LOCAL_CONSULT_PASSWORD}`).toString("base64")
          : client;
    await page.setExtraHTTPHeaders({ Authorization: auth });
    const url = "http://127.0.0.1:48671" + route;
    console.log(`open ${base}-${width} ${url}`);
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 45000 });
    await page.waitForFunction(
      (text) =>
        document.body.innerText.includes(text) && !document.body.innerText.includes("読み込み中") && !document.body.innerText.includes("読み込めません"),
      needle,
      { timeout: 45000 },
    );
    if (base === "04-procedures-list") {
      const rows = page.locator("tbody tr");
      await rows.nth(0).locator("input[type=checkbox]").check();
      await rows.nth(16).locator("input[type=checkbox]").check();
      await page.getByText("2 件選択中").waitFor({ state: "visible", timeout: 3000 });
    }
    const height = await page.evaluate(() =>
      Math.max(document.documentElement.scrollHeight, document.body.scrollHeight, document.documentElement.clientHeight),
    );
    await page.setViewportSize({ width, height });
    await page.waitForFunction((text) => document.body.innerText.includes(text), needle, { timeout: 3000 });
    const path = `${out}/${base}-${width}.png`;
    await page.screenshot({ path, fullPage: true, animations: "disabled", timeout: 45000 });
    console.log(`saved ${path} height=${height}`);
  }
  await ctx.close();
};
try {
  await runWidth(Number(process.argv[3]), [pages[Number(process.argv[2])]]);
} finally {
  await b.close();
}
