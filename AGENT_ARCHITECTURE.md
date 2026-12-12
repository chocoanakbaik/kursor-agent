# Kursor Agent interaction architecture

## Coordinate contract

The agent reads screen resolution, available screen size, viewport dimensions, visual viewport scale, device pixel ratio, document size, and scroll offsets independently. Playwright mouse coordinates are main-frame CSS pixels relative to the viewport, not physical screen pixels and not document coordinates.

Every action uses a fresh viewport measurement. Pointer destinations are clamped to the visible viewport. Element bounding boxes are read again after scrolling or navigation instead of reusing stale coordinates.

## Input pipeline

1. Observe the active page, viewport, scroll containers, interactive elements, frames, and open tabs.
2. Resolve a target by accessible role and name, visible text, or an explicit selector.
3. If a target is outside its nearest scroll container, move the pointer into that container and send wheel input until the target is reachable.
4. Move the pointer along a timed trajectory.
5. Send mouse down and mouse up events for the actual click or drag.
6. Detect URL, title, active-panel, DOM-text, or page-count changes.
7. Read the active page again before choosing the next action.

## Scrolling

Wheel input is sent through page.mouse.wheel at the current pointer location. This allows the browser to route the input to the scrollable element under the pointer, including nested panels. The agent reports document scrolling and separately enumerates scrollable elements.

A target click first checks the target's bounding box and its nearest scrollable ancestor. If the target is below or above the visible part of that ancestor, the agent scrolls that ancestor with wheel input and measures the target again.

## Drag, selection, and resize

The drag primitive performs pointer movement, mouse down, interpolated pointer movement, and mouse up. Auto-scroll can send wheel input while the drag is active near a viewport edge.

A browser cannot impose a universal selection-box policy on every website. Whether partial intersection or full containment selects an object is owned by the target application's selection implementation. Likewise, a resize operation is a drag directed at an application's real resize handle. Kursor Agent supplies the pointer gesture; it does not invent selection handles or draw a decorative selection rectangle over the TCS website.

## Navigation and context refresh

The TCS homepage contains sidebar links that activate panels and update the hash without replacing the document. Other sidebar and content links navigate to separate routes such as TCS Insight. The runtime checks both active-panel changes and URL changes.

BrowserContext page events track newly opened tabs and popups. The inspection response also lists frames. After a navigation or popup, the current page is inspected again so that the next target is resolved against the new document.

## Runtime boundary

The runtime controls Chromium through Playwright. It is not an operating-system-wide mouse driver and does not control unrelated desktop applications. The local API listens on 127.0.0.1 only. A future OS-level provider can implement the same action contract if system-wide control is required.
