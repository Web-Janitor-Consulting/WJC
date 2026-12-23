// This site: its pages, and the things on them that change.
import { expect, test } from "@playwright/test";
import { accessible, everyPage, open, speed } from "site-checks";

const pages = ["/", "/about/", "/services/", "/contact/"];

everyPage(pages);

speed(pages, { score: 95, lcp: 1500, tbt: 100, cls: 0.01, totalKB: 100, scriptKB: 5 });

test("the not found page is accessible", async ({ page }) => {
  await open(page, "/not-a-page/", 404);
  await accessible(page);
});

for (const javaScriptEnabled of [true, false]) {
  test.describe(`contact form, JavaScript ${javaScriptEnabled ? "on" : "off"}`, () => {
    test.use({ javaScriptEnabled });

    test("says so when a message sends", async ({ page }) => {
      test.skip(!!process.env.BASE_URL, "would send a real email");
      await fillIn(page, { email: "pat@example.com" });
      await expect(page).toHaveTitle(/^Sent: /);
      await expect(page.locator("#contact-thanks")).toBeFocused();
      await expect(page.locator("form")).toHaveCount(0);
      if (javaScriptEnabled) await accessible(page);
    });

    test("keeps the message when it doesn't", async ({ page }) => {
      await fillIn(page, { email: "pat@nowhere" }); // the Worker turns this address down
      await expect(page).toHaveTitle(/^Not sent: /);
      await expect(page.locator("#contact-error")).toBeFocused();
      await expect(page.getByLabel("Name")).toHaveValue('"><b>Pat</b>');
      await expect(page.getByLabel("Email")).toHaveValue("pat@nowhere");
      await expect(page.getByLabel("What’s going on?")).toHaveValue("</textarea><b>It broke.</b>");
      if (javaScriptEnabled) await accessible(page);
    });

    test("turns away a message sent too fast to be a person", async ({ page }) => {
      test.skip(!!process.env.BASE_URL, "would send a real email if it broke");
      await fillIn(page, { email: "pat@example.com", tooFast: true });
      await expect(page).toHaveTitle(/^Not sent: /);
      await expect(page.getByLabel("Email")).toHaveValue("pat@example.com");
    });
  });
}

async function fillIn(page, { email, tooFast = false }) {
  await page.goto("/contact/");
  await page.locator("form").evaluate((form) => { form.noValidate = true; }); // get past the browser, to the Worker
  // Tests fill in the form as fast as a bot, so move the load time.
  await page.locator("#loaded").evaluate((field, ms) => { field.value = Date.now() - ms; }, tooFast ? 0 : 60000);
  await page.getByLabel("Name").fill('"><b>Pat</b>');
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("What’s going on?").fill("</textarea><b>It broke.</b>");
  await page.getByRole("button", { name: "Send it" }).click();
}

test("the valve shuts off the paint and turns it back on", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route(/main\.css/, async (route) => { // a slow stylesheet used to lose the valve in Safari
    await new Promise((done) => setTimeout(done, 300));
    await route.continue();
  });
  await open(page, "/");
  const paint = () => page.evaluate(() => getComputedStyle(document.querySelector("h1")).textTransform);

  await page.getByRole("button", { name: "Shut off the paint" }).press("Enter");
  await expect(page.getByRole("status")).toContainText("Nothing broke");
  expect(await paint()).toBe("none");
  await accessible(page, { except: ["target-size"] }); // bare browser links, which WCAG lets off

  await page.getByRole("button", { name: "Turn the paint back on" }).press("Enter");
  await expect(page.getByRole("status")).toBeEmpty();
  expect(await paint()).toBe("uppercase");
});
