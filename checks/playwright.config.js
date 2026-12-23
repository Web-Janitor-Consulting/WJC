import { tmpdir } from "node:os";
import { defineConfig, devices } from "@playwright/test";

const live = process.env.BASE_URL; // check a site that's already up instead of the local build
const shared = /@once|@speed/; // things one browser is enough for

export default defineConfig({
  testDir: ".",
  outputDir: "../.check/results",
  reporter: [["list"], ["html", { outputFolder: "../.check/report", open: "never" }]],
  fullyParallel: true,
  workers: 4,
  use: { baseURL: live ?? "http://localhost:8790" },
  webServer: live ? undefined : {
    // The real Worker with the real config. Locally, email is only pretend.
    command: "npx wrangler dev --assets .check/site --port 8790 --inspector-port 9330",
    cwd: "..",
    url: "http://localhost:8790/",
  },
  projects: [
    { name: "desktop", use: devices["Desktop Chrome"], grepInvert: /@speed/ },
    { name: "phone", use: devices["Pixel 7"], grepInvert: shared },
    { name: "safari", use: devices["iPhone 15"], grepInvert: shared },
    {
      name: "firefox",
      grepInvert: shared,
      use: {
        ...devices["Desktop Firefox"],
        // macOS 27 won't let Firefox start from a terminal without this. microsoft/playwright#42768
        launchOptions: { env: { ...process.env, CFFIXED_USER_HOME: tmpdir() } },
      },
    },
    { name: "speed", grep: /@speed/, workers: 1, timeout: 90_000, dependencies: ["desktop", "phone", "safari", "firefox"] },
  ],
});
