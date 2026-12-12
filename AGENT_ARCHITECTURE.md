# Kursor Agent interaction architecture

## Coordinate contract

The agent reads browser-reported screen and available-screen dimensions in CSS pixels, viewport dimensions, visual viewport scale, device pixel ratio, document size, and scroll offsets independently. A device-pixel estimate is derived from screen CSS pixels multiplied by DPR; it is approximate and is not treated as a guaranteed hardware resolution. Playwright mouse coordinates are main-frame CSS pixels relative to the viewport, not physical screen pixels and not document coordinates.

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

Wheel input is sent through page.mouse.wheel at the pointer location. The browser routes the input to the scrollable element under the pointer, including nested panels. During a drag, the agent checks the scrollable ancestor under the pointer and can send wheel input when the pointer approaches that container's edge.

A target click checks the target's bounding box and nearest scrollable ancestor. If the target is outside the visible portion of that ancestor, the agent scrolls the ancestor with wheel input and measures the target again.

## Drag, selection, and resize

The drag primitive performs pointer movement, mouse down, interpolated pointer movement, and mouse up. Auto-scroll can send wheel input while the drag is active near a scroll-container edge.

The selection-area action performs a real drag gesture, normalizes the rectangle coordinates, and reports matching visible elements using either intersection or full containment. It does not draw a fake blue overlay or claim that the target application has selected those elements. The target application's own selection handler remains authoritative.

A resize operation is a drag directed at an application's real resize handle. Kursor Agent supplies the pointer gesture; it does not invent resize handles.

## Navigation and context refresh

The TCS homepage contains sidebar links that activate panels and update the hash without replacing the document. Other sidebar and content links navigate to separate routes such as TCS Insight. The runtime checks both active-panel changes and URL changes.

BrowserContext page events track newly opened tabs and popups. The inspection response also lists frames. After a navigation or popup, the current page is inspected again so that the next target is resolved against the new document.

## Runtime boundary

The runtime controls Chromium through Playwright. It is not an operating-system-wide mouse driver and does not control unrelated desktop applications. The local API listens on 127.0.0.1 only. A future OS-level provider can implement the same action contract if system-wide control is required.
