// The baseline: what every page has to pass, on any site. Nothing in here is about one site,
// so it can be copied as is. See README.md. Baseline version 1.
import { chromium, expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const once = { tag: "@once" }; // one browser is enough

export function everyPage(paths) {
  for (const path of paths) {
    test.describe(path, () => {
      test("is accessible, no script errors", async ({ page }) => {
        const errors = [];
        page.on("pageerror", (error) => errors.push(error.message));
        await open(page, path);
        await accessible(page);
        expect(errors).toEqual([]);
      });

      test("fits a screen 320px wide", once, async ({ page }) => {
        await page.setViewportSize({ width: 320, height: 640 });
        await open(page, path);
        const extra = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        expect(extra, "px of sideways scrolling").toBeLessThanOrEqual(0);
      });

      test("works from the keyboard", once, async ({ page }) => {
        await page.emulateMedia({ reducedMotion: "reduce" });
        await open(page, path);
        await tabThrough(page);
      });

      test("doesn't jump when the fonts arrive", once, async ({ browser, baseURL }) => {
        // Three phones and the middle score, because one unlucky line break isn't a bug.
        const phones = [];
        for (const width of [360, 390, 412]) phones.push(await fontJump(browser, baseURL + path, width));
        expect.soft(phones.sort((a, b) => a - b)[1], "layout shift, phone").toBeLessThanOrEqual(0.01);
        expect.soft(await fontJump(browser, baseURL + path, 1280), "layout shift, desktop").toBeLessThanOrEqual(0.01);
      });
    });
  }
}

export async function open(page, path, status = 200) {
  const response = await page.goto(path);
  expect(response.status(), path).toBe(status);
  await page.evaluate(() => document.fonts.ready.then(() => {}));
}

// axe's default rules, plus what they leave out: link size, contrast it couldn't work out, and autofill hints.
// Call it again after changing the page: axe only sees what's showing. `except` turns rules off by name.
export async function accessible(page, { except = [] } = {}) {
  const rules = { "target-size": { enabled: true } }; // WCAG 2.2 AA, but axe leaves it off
  for (const rule of except) rules[rule] = { enabled: false };
  const { violations, incomplete } = await new AxeBuilder({ page }).options({ rules }).analyze();
  const list = (results) => results.flatMap((r) => r.nodes.map((n) => `${r.id}: ${n.target.join(" ")} (${r.help})`));
  expect.soft(list(violations), "axe").toEqual([]);

  const unsure = incomplete.find((r) => r.id === "color-contrast")?.nodes ?? [];
  expect.soft(await lowContrast(page, unsure.map((n) => n.target)), "contrast, measured").toEqual([]);

  for (const line of list(incomplete.filter((r) => r.id !== "color-contrast"))) {
    test.info().annotations.push({ type: "look at this", description: line });
  }

  const noHint = await page.evaluate(() =>
    [...document.querySelectorAll("input:not([type=hidden]):not([autocomplete])")]
      .filter((el) => el.checkVisibility() && /^(name|e?mail|tel|phone)$/i.test(`${/email|tel/.exec(el.type) ?? el.name}`))
      .map((el) => el.outerHTML));
  expect.soft(noHint, "fields about the visitor need autocomplete (WCAG 1.3.5)").toEqual([]);
}

// axe can't judge text over a picture. Photograph the page without its text and read the colors behind it.
async function lowContrast(page, targets) {
  if (!targets.length || page.context().browser().browserType() !== chromium) return [];
  const { width, height: before } = page.viewportSize();
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  await page.setViewportSize({ width, height });
  const texts = await page.evaluate((targets) => targets.flatMap((target) => {
    const el = target.length === 1 && document.querySelector(target[0]);
    if (!el) return [];
    const { color, fontSize, fontWeight } = getComputedStyle(el);
    const size = parseFloat(fontSize);
    const need = size >= 24 || (size >= 18.66 && fontWeight >= 700) ? 3 : 4.5;
    return [...el.childNodes].filter((n) => n.nodeType === 3 && n.data.trim()).map((node) => {
      const range = document.createRange();
      range.selectNodeContents(node);
      const boxes = [...range.getClientRects()].map((r) => [r.x + scrollX, r.y + scrollY, r.width, r.height]);
      return { text: node.data.trim().slice(0, 40), color, need, boxes };
    });
  }), targets);

  const reader = await page.context().newPage();
  const low = [];
  const slice = 4000; // Chrome can't photograph a very tall page in one go
  for (let top = 0; top < height; top += slice) {
    const png = await page.screenshot({
      clip: { x: 0, y: top, width, height: Math.min(slice, height - top) },
      scale: "css",
      animations: "disabled",
      style: "* { color: transparent !important; -webkit-text-stroke-color: transparent !important; text-decoration-color: transparent !important; text-shadow: none !important; }",
    });
    low.push(...await reader.evaluate(async ({ png, texts, top }) => {
      const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob());
      const canvas = new OffscreenCanvas(image.width, image.height).getContext("2d", { willReadFrequently: true });
      canvas.drawImage(image, 0, 0);
      const light = ([r, g, b]) => [r, g, b].map((v) => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
        .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
      return texts.flatMap(({ text, color, need, boxes }) => {
        const ink = light(color.match(/[\d.]+/g).map(Number));
        let all = 0, bad = 0;
        for (const [x, y, w, h] of boxes) {
          if (w < 1 || h < 1 || y + h <= top || y >= top + image.height) continue;
          const { data } = canvas.getImageData(x, y - top, w, h);
          for (let i = 0; i < data.length; i += 4) {
            if (!data[i + 3]) continue; // past the edge of the picture
            const behind = light(data.subarray(i, i + 3));
            const ratio = (Math.max(ink, behind) + 0.05) / (Math.min(ink, behind) + 0.05);
            all++;
            if (ratio < need) bad++;
          }
        }
        // Under 15% is a line or an edge passing behind the text's box, not the letters.
        return bad / all > 0.15 ? [`"${text}" is under ${need}:1 on ${Math.round(100 * bad / all)}% of what's behind it`] : [];
      });
    }, { png: png.toString("base64"), texts, top }));
  }
  await reader.close();
  await page.setViewportSize({ width, height: before });
  return low;
}

// Tab from top to bottom. Every stop has to be on screen, uncovered, and look different when it has focus.
async function tabThrough(page) {
  const problems = [];
  let last;
  for (let stops = 0; stops < 500; stops++) {
    await page.keyboard.press("Tab");
    const stop = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return null;
      const spots = [...el.getClientRects()].flatMap((r) =>
        [[0.5, 0.5], [0.1, 0.2], [0.9, 0.2], [0.1, 0.8], [0.9, 0.8]].map(([x, y]) => document.elementFromPoint(r.x + r.width * x, r.y + r.height * y)));
      const { outlineStyle, outlineWidth, boxShadow } = getComputedStyle(el);
      window.stops ??= [];
      const again = window.stops.indexOf(el);
      window.stops.push(el);
      return {
        name: `${el.tagName.toLowerCase()} "${(el.ariaLabel || el.innerText || el.name || "").trim().slice(0, 40)}"`,
        again,
        seen: spots.some((at) => at && (el.contains(at) || at.contains(el))),
        outlined: (outlineStyle !== "none" && parseFloat(outlineWidth) > 0) || boxShadow !== "none",
      };
    });
    if (!stop || stop.again === 0) break; // off the end, or back to the start
    if (stop.again > 0) { problems.push(`stuck at ${stop.name}, after ${last}`); break; }
    if (!stop.seen) problems.push(`can't see ${stop.name} when it has focus`);
    if (!stop.outlined && !await looksFocused(page)) problems.push(`${stop.name} looks the same with and without focus`);
    last = stop.name;
  }
  expect(last, "something to tab to").toBeTruthy();
  expect(problems).toEqual([]);
}

// No outline or shadow on the element itself, so compare pictures: the ring may be on the card around it.
async function looksFocused(page) {
  const el = await page.evaluateHandle(() => document.activeElement);
  const focused = await page.screenshot({ animations: "disabled" });
  await el.evaluate((node) => node.blur());
  const plain = await page.screenshot({ animations: "disabled" });
  await el.evaluate((node) => node.focus());
  return !focused.equals(plain);
}

// How far things move when the web fonts replace the fallback. Holds the fonts back so the swap really happens.
async function fontJump(browser, url, width) {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  let held = 0;
  await page.route(/\.woff2?($|\?)/, async (route) => {
    held++;
    await new Promise((done) => setTimeout(done, 1000));
    await route.continue().catch(() => {});
  });
  await page.addInitScript(() => {
    window.shift = 0;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) if (!entry.hadRecentInput) window.shift += entry.value;
    }).observe({ type: "layout-shift", buffered: true });
  });
  await page.goto(url);
  const shift = await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise((done) => requestAnimationFrame(() => setTimeout(done, 200)));
    return window.shift;
  });
  await page.close();
  expect(held, "web fonts loaded").toBeGreaterThan(0);
  return shift;
}

// Lighthouse as a slow phone, three runs, middle result. Runs last and alone so nothing skews the timing.
export function speed(paths, limits) {
  for (const path of paths) {
    test(`${path} is fast`, { tag: "@speed" }, async ({ baseURL }, info) => {
      const { default: lighthouse } = await import("lighthouse");
      const runs = [];
      for (let i = 0; i < 3; i++) {
        const port = 9223;
        const browser = await chromium.launch({ channel: "chromium", args: [`--remote-debugging-port=${port}`] });
        const { lhr, report } = await lighthouse(baseURL + path, { port, output: "html", logLevel: "error" });
        await browser.close();
        if (i === 0) await info.attach("lighthouse.html", { body: report, contentType: "text/html" });
        const kb = (type) => lhr.audits["network-requests"].details.items
          .filter((r) => !type || r.resourceType === type).reduce((sum, r) => sum + r.transferSize, 0) / 1024;
        runs.push({
          score: lhr.categories.performance.score * 100,
          lcp: lhr.audits["largest-contentful-paint"].numericValue,
          tbt: lhr.audits["total-blocking-time"].numericValue,
          cls: lhr.audits["cumulative-layout-shift"].numericValue,
          totalKB: kb(),
          scriptKB: kb("Script"),
        });
      }
      const middle = (key) => runs.map((run) => run[key]).sort((a, b) => a - b)[1];
      const result = Object.fromEntries(Object.keys(runs[0]).map((key) => [key, Number(middle(key).toFixed(2))]));
      console.log(`  ${path}`, JSON.stringify(result));
      for (const [key, limit] of Object.entries(limits)) {
        if (key === "score") expect.soft(result.score, "Lighthouse score").toBeGreaterThanOrEqual(limit);
        else expect.soft(result[key], key).toBeLessThanOrEqual(limit);
      }
    });
  }
}
