import { defineConfig } from "@playwright/test"
import { randomUUID } from "node:crypto"
import { resolve } from "node:path"
export default defineConfig({
  testDir: "./e2e",
  workers: 1,
  retries: 0,
  reporter: "list",
  timeout: 45000,
  use: {
    baseURL: "http://127.0.0.1:3145",
    viewport: { width: 390, height: 844 },
    locale: "en-MY",
    ...(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {}),
    trace: "retain-on-failure",
  },
  webServer: [
    {
      command: "npm run start -- --port 3145",
      url: "http://127.0.0.1:3145",
      reuseExistingServer: false,
      env: {
        INVOISKAKI_DATA_DIR: resolve(".data", "qa-" + randomUUID()),
        NEXT_TELEMETRY_DISABLED: "1",
        DEMO_CACHE: "1",
        APP_BASE_URL: "http://127.0.0.1:3146",
      },
    },
    {
      command: "npm run buyer:serve",
      port: 3146,
      reuseExistingServer: false,
      env: { BUYER_HOST: "127.0.0.1", BUYER_PORT: "3146", SELLER_PORT: "3145" },
    },
  ],
})
