import { defineConfig, devices } from "@playwright/test";

const port = 3107;

// Runs in the Chrome that is installed, against a production build: `npm run e2e`.
export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  workers: 4,
  retries: 0,
  reporter: "line",
  timeout: 30_000,
  use: {
    baseURL: `http://localhost:${port}`,
    channel: "chrome",
    // Somebody who has answered the question about cookies, so that it is in nobody's way.
    storageState: {
      cookies: [{ name: "tl_consent", value: "essential", domain: "localhost", path: "/", expires: -1, httpOnly: false, secure: false, sameSite: "Lax" }],
      origins: [],
    },
  },
  webServer: {
    command: `npx next start -p ${port}`,
    url: `http://localhost:${port}`,
    reuseExistingServer: false,
  },
  projects: [
    { name: "desktop", use: { viewport: { width: 1280, height: 800 } } },
    {
      name: "phone",
      use: { ...devices["Pixel 7"], channel: "chrome", viewport: { width: 390, height: 844 } },
    },
    {
      name: "still",
      use: { viewport: { width: 1280, height: 800 }, contextOptions: { reducedMotion: "reduce" } },
    },
    { name: "no-script", use: { viewport: { width: 1280, height: 800 }, javaScriptEnabled: false } },
  ],
});
