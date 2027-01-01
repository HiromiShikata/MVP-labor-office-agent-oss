import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./src/web",
  workers: 1,
  projects: [
    { name: "web-screens-on", testMatch: "**/web-screens-on.e2e.spec.ts", use: { ...devices["Desktop Chrome"], baseURL: "http://127.0.0.1:18871" } },
    {
      name: "web-screens-off",
      testMatch: "**/web-screens-off.e2e.spec.ts",
      use: { ...devices["Desktop Chrome"], baseURL: "http://127.0.0.1:18872", httpCredentials: { username: "e2e-office", password: "e2e-office-password" } },
    },
  ],
  webServer: [
    {
      command: "bash scripts/e2e-launch.sh on 18871",
      url: "http://127.0.0.1:18871/health",
      headers: { Authorization: `Basic ${Buffer.from("e2e-office:e2e-office-password").toString("base64")}` },
      reuseExistingServer: false,
    },
    {
      command: "bash scripts/e2e-launch.sh off 18872",
      url: "http://127.0.0.1:18872/health",
      headers: { Authorization: `Basic ${Buffer.from("e2e-office:e2e-office-password").toString("base64")}` },
      reuseExistingServer: false,
    },
  ],
});
