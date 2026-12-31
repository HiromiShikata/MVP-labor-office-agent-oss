import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globalSetup: ["./src/migrated-database-template.global-setup.ts"],
    projects: [
      {
        extends: true,
        test: {
          name: "node",
          environment: "node",
          include: ["src/**/*.test.ts"],
          globalSetup: ["./src/migrated-database-template.global-setup.ts"],
        },
      },
      {
        extends: true,
        test: {
          name: "web",
          environment: "jsdom",
          include: ["src/**/*.test.tsx"],
          setupFiles: ["src/web/test-setup.ts"],
        },
      },
    ],
  },
});
