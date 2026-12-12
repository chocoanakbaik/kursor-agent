import assert from "node:assert/strict";
import { BrowserAgent } from "./engine.js";

process.env.KURSOR_HEADLESS = "1";
const baseUrl = process.env.KURSOR_TARGET_URL || "http://127.0.0.1:5173/";
const agent = new BrowserAgent();
const results = [];

try {
  let state = await agent.start({
    url: baseUrl,
    viewport: { width: 1366, height: 768 }
  });
  assert.match(state.title, /The Choco Studios/i);
  assert.equal(state.viewport.width, 1366);
  results.push("TCS official homepage loaded in a measured viewport");

  const sidebarPanels = [
    ["home", "Home"],
    ["studio", "Studio"],
    ["services", "Services"],
    ["work", "Work"],
    ["ecosystem", "Ecosystem"],
    ["founder-profile", "Founder"],
    ["principles", "Principles"],
    ["footer", "Contact"]
  ];

  for (const [panelId, label] of sidebarPanels) {
    const result = await agent.clickTarget({ role: "link", name: label });
    state = result.state;
    assert.equal(state.activePanel, panelId, "Sidebar should activate " + panelId);
    results.push("sidebar panel activated: " + panelId);
  }

  state = (await agent.clickTarget({ role: "link", name: "TCS Insight" })).state;
  assert.match(state.url, /\/insight\/?$/);
  assert.match(state.title, /TCS Insight/i);
  results.push("sidebar navigation opened the separate TCS Insight route");

  const routes = [
    ["/about/the-choco-studios/", /About The Choco Studios/i],
    ["/about/hasby-prasetya-saprudin/", /Hasby Prasetya Saprudin/i],
    ["/karya/", /Karya TCS/i],
    ["/bergabung/", /Bergabung.*Berkontribusi/i]
  ];

  for (const [path, expectedTitle] of routes) {
    state = (await agent.navigate({ url: new URL(path, baseUrl).href })).state;
    assert.match(state.title, expectedTitle, "Expected the distinct page title at " + path);
    results.push("separate route loaded: " + path);
  }

  const beforeScroll = state.document.scrollY;
  state = (await agent.scroll({ deltaY: 620, x: 680, y: 600 })).state;
  if (state.document.canScrollY) {
    assert.ok(state.document.scrollY > beforeScroll, "Wheel input should change document scroll position.");
    results.push("wheel input changed the document scroll position");
  } else {
    results.push("wheel input dispatched on a route without document overflow");
  }

  await agent.movePointer(240, 180);
  results.push("viewport-relative pointer movement completed");

  const selection = await agent.selectRectangle({
    from: { x: 60, y: 140 },
    to: { x: 900, y: 620 },
    mode: "intersect",
    autoScroll: true
  });
  assert.ok(Array.isArray(selection.candidates));
  results.push("drag gesture and selection-area hit testing completed");

  process.stdout.write(JSON.stringify({ ok: true, checks: results }, null, 2) + "\n");
} catch (error) {
  process.stderr.write("Kursor Agent smoke test failed: " + error.message + "\n");
  process.exitCode = 1;
} finally {
  await agent.stop().catch(() => {});
}
