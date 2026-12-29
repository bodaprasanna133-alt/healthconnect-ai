import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 60000,
  workers: 1,
  retries: 0,
  use: {
    baseURL: "http://127.0.0.1:4173",
    headless: true,
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  webServer: [
    {
      command: "node ../server/server.js",
      url: "http://127.0.0.1:5001/api/health",
      reuseExistingServer: false,
      timeout: 30000,
      env: {
        PORT: "5001",
        CLIENT_URL: "http://127.0.0.1:4173",
      },
    },
    {
      command: "npm run dev -- --port 4173 --host 127.0.0.1",
      url: "http://127.0.0.1:4173",
      reuseExistingServer: false,
      timeout: 30000,
      env: {
        VITE_API_URL: "http://127.0.0.1:5001/api",
      },
    },
  ],
});
