import { chromium } from "playwright";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

function normalizeHttpUrl(value) {
  const url = new URL(value);
  if (!["http:", "https:"].includes(url.protocol)) throw new Error("Only HTTP and HTTPS destinations are supported.");
  return url.href;
}

export class BrowserAgent {
  constructor() {
    this.browser = null;
    this.context = null;
    this.page = null;
    this.pages = new Set();
    this.pointer = { x: 0, y: 0 };
    this.startedAt = null;
  }

  get running() {
    return Boolean(this.browser?.isConnected() && this.page && !this.page.isClosed());
  }

  attachPage(page) {
    if (this.pages.has(page)) return;
    this.pages.add(page);
    this.page = page;
    page.on("close", () => {
      this.pages.delete(page);
      if (this.page === page) this.page = [...this.pages].filter((item) => !item.isClosed()).at(-1) || null;
    });
  }

  requirePage() {
    if (!this.running) throw new Error("No active browser session. Start a session first.");
    return this.page;
  }

  async start({ url, viewport } = {}) {
    if (this.running) return this.inspect();
    const targetUrl = normalizeHttpUrl(url || process.env.KURSOR_TARGET_URL || "http://127.0.0.1:5173/");
    const requestedWidth = Number(viewport?.width);
    const requestedHeight = Number(viewport?.height);
    const hasCustomViewport = Number.isFinite(requestedWidth) && requestedWidth > 0 &&
      Number.isFinite(requestedHeight) && requestedHeight > 0;
    const contextOptions = hasCustomViewport
      ? {
          viewport: {
            width: clamp(Math.round(requestedWidth), 800, 3840),
            height: clamp(Math.round(requestedHeight), 600, 2160)
          },
          deviceScaleFactor: 1
        }
      : { viewport: null };
    this.browser = await chromium.launch({
      headless: process.env.KURSOR_HEADLESS === "1",
      args: process.env.KURSOR_HEADLESS === "1" ? [] : ["--start-maximized"]
    });
    this.context = await this.browser.newContext(contextOptions);
    this.context.on("page", (page) => this.attachPage(page));
    this.page = await this.context.newPage();
    this.attachPage(this.page);
    await this.page.goto(targetUrl, { waitUntil: "domcontentloaded", timeout: 30000 });
    await this.page.waitForLoadState("networkidle", { timeout: 2500 }).catch(() => {});
    const dimensions = await this.page.evaluate(() => ({ width: innerWidth, height: innerHeight }));
    this.pointer = { x: Math.round(dimensions.width / 2), y: Math.round(dimensions.height / 2) };
    this.startedAt = new Date().toISOString();
    return this.inspect();
  }

  async stop() {
    if (this.browser) await this.browser.close().catch(() => {});
    this.browser = null;
    this.context = null;
    this.page = null;
    this.pages.clear();
    this.pointer = { x: 0, y: 0 };
    this.startedAt = null;
    return { running: false };
  }

  async inspect() {
    const page = this.requirePage();
    const pageState = await page.evaluate(() => {
      const textOf = (element) => {
        const labelText = element.labels
          ? [...element.labels].map((label) => label.innerText).join(" ")
          : "";
        return (
          element.getAttribute("aria-label") ||
          element.getAttribute("title") ||
          labelText ||
          element.getAttribute("placeholder") ||
          element.innerText ||
          element.value ||
          ""
        ).replace(/\s+/g, " ").trim().slice(0, 140);
      };
      const rectOf = (element) => {
        const rect = element.getBoundingClientRect();
        return {
          x: Math.round(rect.x), y: Math.round(rect.y),
          width: Math.round(rect.width), height: Math.round(rect.height),
          top: Math.round(rect.top), right: Math.round(rect.right),
          bottom: Math.round(rect.bottom), left: Math.round(rect.left)
        };
      };
      const isVisible = (element) => {
        const rect = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        return rect.width > 0 && rect.height > 0 &&
          style.display !== "none" && style.visibility !== "hidden" &&
          Number(style.opacity) !== 0;
      };
      const root = document.scrollingElement || document.documentElement;
      const activePanel = document.querySelector("#home > [data-panel].is-active");
      const scrollContainers = [...document.querySelectorAll("*")]
        .filter((element) => {
          const style = getComputedStyle(element);
          const vertical = /(auto|scroll|overlay)/.test(style.overflowY) &&
            element.scrollHeight > element.clientHeight + 2;
          const horizontal = /(auto|scroll|overlay)/.test(style.overflowX) &&
            element.scrollWidth > element.clientWidth + 2;
          return (vertical || horizontal) && isVisible(element);
        })
        .slice(0, 40)
        .map((element, index) => ({
          index, tag: element.tagName.toLowerCase(), id: element.id || null,
          className: typeof element.className === "string" ? element.className.slice(0, 100) : "",
          scrollTop: Math.round(element.scrollTop), scrollLeft: Math.round(element.scrollLeft),
          scrollHeight: element.scrollHeight, scrollWidth: element.scrollWidth,
          clientHeight: element.clientHeight, clientWidth: element.clientWidth,
          rect: rectOf(element)
        }));
      const interactiveElements = [...document.querySelectorAll(
        'a[href],button,input:not([type="hidden"]),textarea,select,[role="button"],[role="link"]'
      )].filter(isVisible).slice(0, 100).map((element) => {
        const tag = element.tagName.toLowerCase();
        const type = (element.getAttribute("type") || "").toLowerCase();
        let role = element.getAttribute("role");
        if (!role) {
          if (tag === "a") role = "link";
          else if (tag === "button") role = "button";
          else if (tag === "select") role = "combobox";
          else if (tag === "textarea") role = "textbox";
          else if (tag === "input") {
            if (type === "checkbox") role = "checkbox";
            else if (type === "radio") role = "radio";
            else if (type === "search") role = "searchbox";
            else if (type === "number") role = "spinbutton";
            else if (type === "range") role = "slider";
            else if (["button", "submit", "reset", "image"].includes(type)) role = "button";
            else role = "textbox";
          } else role = tag;
        }
        return { role, tag, label: textOf(element), href: element.getAttribute("href"), type, rect: rectOf(element) };
      });
      return {
        url: location.href, title: document.title, language: document.documentElement.lang || null,
        screen: {
          width: screen.width,
          height: screen.height,
          availWidth: screen.availWidth,
          availHeight: screen.availHeight,
          estimatedDeviceWidth: Math.round(screen.width * devicePixelRatio),
          estimatedDeviceHeight: Math.round(screen.height * devicePixelRatio)
        },
        viewport: {
          width: innerWidth, height: innerHeight, dpr: devicePixelRatio,
          visualWidth: Math.round(visualViewport?.width || innerWidth),
          visualHeight: Math.round(visualViewport?.height || innerHeight),
          visualScale: visualViewport?.scale || 1
        },
        document: {
          width: root.scrollWidth, height: root.scrollHeight,
          clientWidth: root.clientWidth, clientHeight: root.clientHeight,
          scrollX: Math.round(scrollX), scrollY: Math.round(scrollY),
          canScrollX: root.scrollWidth > root.clientWidth + 2,
          canScrollY: root.scrollHeight > root.clientHeight + 2
        },
        activePanel: activePanel?.dataset.panel || null,
        activeElement: document.activeElement ? {
          tag: document.activeElement.tagName.toLowerCase(), label: textOf(document.activeElement)
        } : null,
        scrollContainers, interactiveElements
      };
    });
    const pages = await Promise.all([...this.pages].filter((item) => !item.isClosed()).map(async (item) => ({
      url: item.url(), title: await item.title().catch(() => "")
    })));
    return {
      running: true, startedAt: this.startedAt, pointer: { ...this.pointer },
      pageCount: pages.length, pages,
      frames: page.frames().map((frame) => ({ name: frame.name(), url: frame.url() })),
      ...pageState
    };
  }

  async movePointer(x, y, { durationMs } = {}) {
    const page = this.requirePage();
    const viewport = await page.evaluate(() => ({ width: innerWidth, height: innerHeight }));
    const target = { x: clamp(Number(x), 0, viewport.width - 1), y: clamp(Number(y), 0, viewport.height - 1) };
    if (!Number.isFinite(target.x) || !Number.isFinite(target.y)) throw new Error("Pointer coordinates must be finite numbers.");
    const from = this.pointer || { x: Math.round(viewport.width / 2), y: Math.round(viewport.height / 2) };
    const distance = Math.hypot(target.x - from.x, target.y - from.y);
    const duration = clamp(Number(durationMs) || 180 + distance * 0.62, 140, 1500);
    const steps = clamp(Math.ceil(duration / 18), 8, 64);
    const length = distance || 1;
    const normalX = -(target.y - from.y) / length;
    const normalY = (target.x - from.x) / length;
    const curve = clamp(distance * 0.035, 0, 24);
    for (let index = 1; index <= steps; index += 1) {
      const t = index / steps;
      const eased = t * t * (3 - 2 * t);
      const bend = Math.sin(Math.PI * t) * curve;
      const nextX = clamp(from.x + (target.x - from.x) * eased + normalX * bend, 0, viewport.width - 1);
      const nextY = clamp(from.y + (target.y - from.y) * eased + normalY * bend, 0, viewport.height - 1);
      await page.mouse.move(nextX, nextY);
      await sleep(duration / steps);
    }
    this.pointer = { x: Math.round(target.x), y: Math.round(target.y) };
    return { pointer: { ...this.pointer }, durationMs: Math.round(duration) };
  }

  async transitionSnapshot(page = this.requirePage()) {
    return page.evaluate(() => ({
      url: location.href, title: document.title,
      activePanel: document.querySelector("#home > [data-panel].is-active")?.dataset.panel || null,
      text: (document.body?.innerText || "").replace(/\s+/g, " ").slice(0, 900),
      interactiveCount: document.querySelectorAll("a[href],button,input,textarea,select").length
    }));
  }

  async waitForTransition(before, timeoutMs = 2800) {
    const started = Date.now();
    while (Date.now() - started < timeoutMs) {
      const page = this.page && !this.page.isClosed() ? this.page : null;
      if (page) {
        const after = await this.transitionSnapshot(page).catch(() => null);
        if (after && (
          page !== before.page || after.url !== before.snapshot.url ||
          after.title !== before.snapshot.title ||
          after.activePanel !== before.snapshot.activePanel ||
          after.text !== before.snapshot.text ||
          after.interactiveCount !== before.snapshot.interactiveCount
        )) {
          await page.waitForLoadState("domcontentloaded", { timeout: 900 }).catch(() => {});
          return { changed: true, from: before.snapshot.url, to: page.url() };
        }
      }
      await sleep(90);
    }
    return { changed: false, from: before.snapshot.url, to: this.page?.url() || before.snapshot.url };
  }

  resolveTarget({ role, name, text, selector, exact = true } = {}) {
    const page = this.requirePage();
    if (selector) return page.locator(selector);
    if (role && name) return page.getByRole(role, { name, exact });
    if (text) return page.getByText(text, { exact });
    if (name) return page.getByText(name, { exact });
    throw new Error("Provide a selector, role and name, or text to identify a target.");
  }

  async scrollTargetIntoView(locator) {
    const page = this.requirePage();
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const box = await locator.boundingBox().catch(() => null);
      if (!box) {
        await locator.waitFor({ state: "visible", timeout: 1800 }).catch(() => {});
        continue;
      }
      const container = await locator.evaluate((element) => {
        let parent = element.parentElement;
        while (parent && parent !== document.body && parent !== document.documentElement) {
          const style = getComputedStyle(parent);
          if (/(auto|scroll|overlay)/.test(style.overflowY) && parent.scrollHeight > parent.clientHeight + 2) {
            const rect = parent.getBoundingClientRect();
            return { rect: { top: rect.top, right: rect.right, bottom: rect.bottom, left: rect.left } };
          }
          parent = parent.parentElement;
        }
        return { rect: { top: 0, right: innerWidth, bottom: innerHeight, left: 0 } };
      });
      const viewportHeight = await page.evaluate(() => innerHeight);
      const top = Math.max(0, container.rect.top);
      const bottom = Math.min(viewportHeight, container.rect.bottom);
      let deltaY = 0;
      if (box.y < top + 12) deltaY = box.y - top - 20;
      else if (box.y + box.height > bottom - 12) deltaY = box.y + box.height - bottom + 20;
      if (Math.abs(deltaY) < 4) return;
      const viewportWidth = await page.evaluate(() => innerWidth);
      const x = clamp((container.rect.left + container.rect.right) / 2, 2, viewportWidth - 2);
      const y = clamp((top + bottom) / 2, 2, viewportHeight - 2);
      await this.movePointer(x, y, { durationMs: 170 });
      await page.mouse.wheel(0, deltaY);
      await sleep(220);
    }
  }

  async clickTarget(options = {}) {
    const locator = this.resolveTarget(options).first();
    await locator.waitFor({ state: "visible", timeout: 8000 });
    await this.scrollTargetIntoView(locator);
    const box = await locator.boundingBox();
    if (!box) throw new Error("The target has no visible bounding box.");
    const viewport = await this.requirePage().evaluate(() => ({ width: innerWidth, height: innerHeight }));
    const left = Math.max(0, box.x);
    const top = Math.max(0, box.y);
    const right = Math.min(viewport.width, box.x + box.width);
    const bottom = Math.min(viewport.height, box.y + box.height);
    if (right <= left || bottom <= top) throw new Error("Target is still outside the visible viewport after scrolling.");
    const beforePage = this.requirePage();
    const before = { page: beforePage, snapshot: await this.transitionSnapshot(beforePage) };
    await this.movePointer((left + right) / 2, (top + bottom) / 2);
    await beforePage.mouse.down();
    await sleep(65);
    await beforePage.mouse.up();
    const transition = await this.waitForTransition(before);
    return {
      action: "click",
      target: { role: options.role || null, name: options.name || options.text || options.selector || null },
      transition,
      state: await this.inspect()
    };
  }

  async clickAt({ x, y, button = "left" } = {}) {
    const page = this.requirePage();
    const before = { page, snapshot: await this.transitionSnapshot(page) };
    await this.movePointer(x, y);
    await page.mouse.down({ button });
    await sleep(65);
    await page.mouse.up({ button });
    const transition = await this.waitForTransition(before);
    return { action: "click-at", transition, state: await this.inspect() };
  }

  async scroll({ deltaY = 0, deltaX = 0, x, y } = {}) {
    const page = this.requirePage();
    const point = {
      x: Number.isFinite(Number(x)) ? Number(x) : this.pointer.x,
      y: Number.isFinite(Number(y)) ? Number(y) : this.pointer.y
    };
    await this.movePointer(point.x, point.y, { durationMs: 170 });
    await page.mouse.wheel(Number(deltaX) || 0, Number(deltaY) || 0);
    await sleep(260);
    return { action: "scroll", state: await this.inspect() };
  }

  async scrollBoundsAt(x, y) {
    return this.requirePage().evaluate(({ x, y }) => {
      let element = document.elementFromPoint(x, y);
      while (element && element !== document.body && element !== document.documentElement) {
        const style = getComputedStyle(element);
        const canY = /(auto|scroll|overlay)/.test(style.overflowY) && element.scrollHeight > element.clientHeight + 2;
        const canX = /(auto|scroll|overlay)/.test(style.overflowX) && element.scrollWidth > element.clientWidth + 2;
        if (canY || canX) {
          const rect = element.getBoundingClientRect();
          return { top: rect.top, right: rect.right, bottom: rect.bottom, left: rect.left, canY, canX };
        }
        element = element.parentElement;
      }
      const root = document.scrollingElement || document.documentElement;
      return {
        top: 0, right: innerWidth, bottom: innerHeight, left: 0,
        canY: root.scrollHeight > root.clientHeight + 2,
        canX: root.scrollWidth > root.clientWidth + 2
      };
    }, { x, y });
  }

  async drag({ from, to, autoScroll = true, durationMs = 700 } = {}) {
    if (!from || !to) throw new Error("Drag requires from:{x,y} and to:{x,y}.");
    const page = this.requirePage();
    const viewport = await page.evaluate(() => ({ width: innerWidth, height: innerHeight }));
    const clampPoint = (point) => ({
      x: clamp(Number(point.x), 0, viewport.width - 1),
      y: clamp(Number(point.y), 0, viewport.height - 1)
    });
    const origin = clampPoint(from);
    const destination = clampPoint(to);
    await this.movePointer(origin.x, origin.y);
    await page.mouse.down();
    const distance = Math.hypot(destination.x - origin.x, destination.y - origin.y);
    const steps = clamp(Math.ceil(distance / 18), 12, 70);
    const edge = 64;
    for (let index = 1; index <= steps; index += 1) {
      const t = index / steps;
      const eased = t * t * (3 - 2 * t);
      const x = origin.x + (destination.x - origin.x) * eased;
      const y = origin.y + (destination.y - origin.y) * eased;
      await page.mouse.move(x, y);
      this.pointer = { x: Math.round(x), y: Math.round(y) };

      if (autoScroll && index % 3 === 0) {
        const bounds = await this.scrollBoundsAt(x, y);
        const top = Math.max(0, bounds.top);
        const bottom = Math.min(viewport.height, bounds.bottom);
        if (bounds.canY && y < top + edge) {
          await page.mouse.wheel(0, -Math.max(45, (top + edge - y) * 2.2));
        } else if (bounds.canY && y > bottom - edge) {
          await page.mouse.wheel(0, Math.max(45, (y - (bottom - edge)) * 2.2));
        }
      }
      await sleep(Math.max(8, durationMs / steps));
    }
    await page.mouse.up();
    await sleep(100);
    return { action: "drag", from: origin, to: destination, state: await this.inspect() };
  }

  async selectRectangle({ from, to, mode = "intersect", autoScroll = true } = {}) {
    if (!["intersect", "contain"].includes(mode)) throw new Error("Selection mode must be intersect or contain.");
    const dragResult = await this.drag({ from, to, autoScroll });
    const actualFrom = dragResult.from;
    const actualTo = dragResult.to;
    const bounds = {
      left: Math.min(actualFrom.x, actualTo.x),
      top: Math.min(actualFrom.y, actualTo.y),
      right: Math.max(actualFrom.x, actualTo.x),
      bottom: Math.max(actualFrom.y, actualTo.y)
    };
    const candidates = await this.requirePage().evaluate(({ bounds, mode }) => {
      const selector = "a[href],button,input,textarea,select,[role],img,article,section,li";
      return [...document.querySelectorAll(selector)].filter((element) => {
        const rect = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        if (!rect.width || !rect.height || style.display === "none" || style.visibility === "hidden") return false;
        if (mode === "contain") {
          return rect.left >= bounds.left && rect.top >= bounds.top &&
            rect.right <= bounds.right && rect.bottom <= bounds.bottom;
        }
        return rect.left < bounds.right && rect.right > bounds.left &&
          rect.top < bounds.bottom && rect.bottom > bounds.top;
      }).slice(0, 100).map((element) => ({
        tag: element.tagName.toLowerCase(),
        label: (element.getAttribute("aria-label") || element.innerText || "").replace(/\s+/g, " ").trim().slice(0, 100),
        rect: (() => {
          const rect = element.getBoundingClientRect();
          return { x: Math.round(rect.x), y: Math.round(rect.y), width: Math.round(rect.width), height: Math.round(rect.height) };
        })()
      }));
    }, { bounds, mode });
    return { action: "select-rectangle", bounds, mode, candidates, state: await this.inspect() };
  }

  async navigate({ url } = {}) {
    const target = normalizeHttpUrl(url);
    const page = this.requirePage();
    await page.goto(target, { waitUntil: "domcontentloaded", timeout: 30000 });
    await page.waitForLoadState("networkidle", { timeout: 2500 }).catch(() => {});
    return { action: "navigate", state: await this.inspect() };
  }

  async screenshot() {
    return this.requirePage().screenshot({ type: "png", fullPage: false });
  }
}
