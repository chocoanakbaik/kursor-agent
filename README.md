# Kursor Agent

Kursor Agent is a local browser-interaction runtime built around a working copy of The Choco Studios official website. The website source is copied from the official repository's main branch; the original repository is not modified.

## Source website

- Source repository: TheChocoStudiosSub/The-Choco-Studios
- Source branch: main
- Source commit: 987e87658c2bc7239eeadcd3cfbf7d108f970763
- Local copy: the root Vite website and its existing routes, assets, language files, and frontend behavior

The copy is intended as a real browser target for interaction development, not a static mockup. Its original sidebar, panel navigation, TCS Insight route, About pages, Karya page, and contribution page are retained.

## Requirements

- Node.js 20 or newer
- npm
- Chromium installed through Playwright

## Run locally

    npm install
    npm run agent:install

Start the TCS website in the first terminal:

    npm run dev

Start the browser-control API in a second terminal:

    npm run agent

Open the control console:

    http://127.0.0.1:5173/kursor-agent.html

Press **Buka browser**. Kursor Agent opens a visible, maximized Chromium window on the local TCS website and uses the host display's actual viewport rather than assuming a fixed 1440 × 900 layout. Pointer movement, mouse down/up, wheel input, and drag actions are sent through Playwright's browser input APIs. There is no CSS cursor overlay pretending to be a real pointer.

## What the runtime does

- Reads browser-reported screen dimensions in CSS pixels, an approximate device-pixel estimate derived from DPR, browser viewport dimensions, device pixel ratio, document dimensions, scroll position, active panel, scroll containers, interactive elements, open pages, and frames.
- Keeps pointer coordinates in CSS pixels relative to the browser viewport and clamps movement to the visible area.
- Moves the pointer using a time-based trajectory, then performs real browser mouse down/up events.
- Sends real wheel input at the pointer location and can scroll the nearest scroll container before clicking an off-screen target.
- Supports pointer drag gestures, nested edge auto-scroll during drag, and intersection or containment hit testing for a dragged selection area. A resize operation can drag an application's real resize handle.
- Detects TCS sidebar panel changes, URL navigation, document changes, and new tabs, then reads the active page again.
- Captures the current browser viewport as a screenshot.

## API

The local API listens on 127.0.0.1:4174.

- GET /health
- GET /api/state
- GET /api/screenshot
- POST /api/session/start
- POST /api/session/stop
- POST /api/cursor/move
- POST /api/cursor/click
- POST /api/target/click
- POST /api/scroll
- POST /api/drag
- POST /api/select
- POST /api/navigate

The API binds to loopback only and accepts browser-console requests from localhost origins. It is not an internet-facing service.

## Validate

Keep the Vite server running, then run:

    npm run agent:smoke

The smoke test opens the copied website in Chromium, uses the real sidebar links, checks the SPA panel transition, opens TCS Insight, visits the internal About and Karya routes, and exercises wheel input.

Build the website and control console with:

    npm run build

## Scope

This runtime controls a Chromium page. It does not claim to control the entire Windows desktop, Windows Explorer, other applications, or the global OS pointer. Those require an operating-system-level computer-use provider. The browser viewport and page coordinate model are deliberately kept separate from physical screen coordinates.
