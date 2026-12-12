import assert from "node:assert/strict";
import { chromium } from "playwright";

const baseUrl = process.env.KURSOR_TARGET_URL || "http://127.0.0.1:5173/";
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
const results = [];

try {
  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 30000 });
  assert.match(await page.title(), /The Choco Studios/i);
  results.push("official homepage loaded");

  await page.getByRole("link", { name: "Studio", exact: true }).click();
  await page.waitForFunction(() =>
    location.hash === "#studio" &&
    document.querySelector("#home > [data-panel].is-active")?.dataset.panel === "studio"
  );
  results.push("sidebar SPA panel navigation verified");

  await page.getByRole("link", { name: "TCS Insight", exact: true }).click();
  await page.waitForURL("**/insight/", { timeout: 12000 });
  await page.waitForLoadState("domcontentloaded");
  assert.match(page.url(), /\/insight\/?$/);
  assert.match(await page.title(), /TCS Insight/i);
  results.push("sidebar full-route navigation to TCS Insight verified");

  const routes = [
    ["/about/the-choco-studios/", /About The Choco Studios/i],
    ["/about/hasby-prasetya-saprudin/", /Hasby Prasetya Saprudin/i],
    ["/karya/", /Karya TCS/i],
    ["/bergabung/", /Bergabung.*Berkontribusi/i]
  ];

  for (const [path, expectedTitle] of routes) {
    const response = await page.goto(new URL(path, baseUrl).href, {
      waitUntil: "domcontentloaded",
      timeout: 30000
    });
    const title = await page.title();
    const bodyText = await page.locator("body").innerText();
    if (!response || !response.ok() || !expectedTitle.test(title)) {
      throw new Error(
        "Route check failed at " + path +
        " (HTTP " + (response?.status() ?? "no response") +
        ", URL " + page.url() + ", title " + title + "). Body: " + bodyText.slice(0, 320)
      );
    }
    results.push("route loaded: " + path);
  }

  const before = await page.evaluate(() => ({
    scrollY: window.scrollY,
    scrollHeight: document.scrollingElement.scrollHeight,
    clientHeight: document.scrollingElement.clientHeight
  }));
  await page.mouse.move(680, 600);
  await page.mouse.wheel(0, 620);
  await page.waitForTimeout(250);
  const after = await page.evaluate(() => ({
    scrollY: window.scrollY,
    scrollHeight: document.scrollingElement.scrollHeight,
    clientHeight: document.scrollingElement.clientHeight
  }));
  if (before.scrollHeight > before.clientHeight + 2) {
    assert.ok(after.scrollY > before.scrollY, "Wheel input should move the scroll position.");
    results.push("real wheel input changed document scroll position");
  } else {
    results.push("route has no document overflow; wheel input was dispatched");
  }

  await page.mouse.move(240, 180);
  results.push("viewport-relative pointer movement dispatched");

  process.stdout.write(JSON.stringify({ ok: true, checks: results }, null, 2) + "\n");
} catch (error) {
  process.stderr.write("Kursor Agent smoke test failed: " + error.message + "\n");
  process.exitCode = 1;
} finally {
  await browser.close();
}
