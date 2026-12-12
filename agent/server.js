import { createServer } from "node:http";
import { BrowserAgent } from "./engine.js";

const HOST = "127.0.0.1";
const PORT = Number(process.env.KURSOR_PORT || 4174);
const agent = new BrowserAgent();
const allowedOrigins = new Set([
  "http://127.0.0.1:5173", "http://localhost:5173",
  "http://127.0.0.1:4173", "http://localhost:4173"
]);

function send(response, status, payload) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff"
  });
  response.end(JSON.stringify(payload));
}

function applyCors(request, response) {
  const origin = request.headers.origin;
  if (!origin) return true;
  if (!allowedOrigins.has(origin)) return false;
  response.setHeader("Access-Control-Allow-Origin", origin);
  response.setHeader("Vary", "Origin");
  response.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  response.setHeader("Access-Control-Allow-Headers", "Content-Type");
  return true;
}

async function readBody(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > 64 * 1024) throw new Error("Request body exceeds 64 KB.");
    chunks.push(chunk);
  }
  return chunks.length ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : {};
}

const server = createServer(async (request, response) => {
  if (!applyCors(request, response)) {
    send(response, 403, { error: "Origin is not allowed." });
    return;
  }
  if (request.method === "OPTIONS") {
    response.writeHead(204);
    response.end();
    return;
  }

  const url = new URL(request.url, "http://" + HOST + ":" + PORT);
  try {
    if (request.method === "GET" && url.pathname === "/health") {
      send(response, 200, { ok: true, running: agent.running, host: HOST, port: PORT });
      return;
    }
    if (request.method === "GET" && url.pathname === "/api/state") {
      send(response, 200, await agent.inspect());
      return;
    }
    if (request.method === "GET" && url.pathname === "/api/screenshot") {
      const image = await agent.screenshot();
      send(response, 200, { image: image.toString("base64") });
      return;
    }
    if (request.method !== "POST") {
      send(response, 404, { error: "Route not found." });
      return;
    }

    const body = await readBody(request);
    let result;
    switch (url.pathname) {
      case "/api/session/start": result = await agent.start(body); break;
      case "/api/session/stop": result = await agent.stop(); break;
      case "/api/cursor/move": result = await agent.movePointer(body.x, body.y, body); break;
      case "/api/cursor/click": result = await agent.clickAt(body); break;
      case "/api/target/click": result = await agent.clickTarget(body); break;
      case "/api/scroll": result = await agent.scroll(body); break;
      case "/api/drag": result = await agent.drag(body); break;
      case "/api/select": result = await agent.selectRectangle(body); break;
      case "/api/navigate": result = await agent.navigate(body); break;
      default:
        send(response, 404, { error: "Route not found." });
        return;
    }
    send(response, 200, result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown agent error.";
    send(response, /No active browser session/.test(message) ? 409 : 400, { error: message });
  }
});

server.listen(PORT, HOST, () => {
  process.stdout.write("Kursor Agent API listening at http://" + HOST + ":" + PORT + "\n");
});

async function shutdown() {
  await agent.stop().catch(() => {});
  server.close(() => process.exit(0));
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
