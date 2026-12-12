import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const heroPath = fileURLToPath(new URL("./src/components/hero.html", import.meta.url));
const homePath = fileURLToPath(new URL("./index.html", import.meta.url));
const agentPath = fileURLToPath(new URL("./kursor-agent.html", import.meta.url));
const publicRoot = fileURLToPath(new URL("./public/", import.meta.url));
const distRoot = fileURLToPath(new URL("./dist/", import.meta.url));
const heroToken = "<!-- TCS_HERO_COMPONENT -->";

function nestedIndexMiddleware(root) {
  return (request, _response, next) => {
    if (!request.url) return next();
    try {
      const url = new URL(request.url, "http://localhost");
      const pathname = decodeURIComponent(url.pathname);
      if (pathname === "/" || !pathname.endsWith("/")) return next();
      const candidate = resolve(root, "." + pathname, "index.html");
      if (!candidate.startsWith(root) || !existsSync(candidate)) return next();
      request.url = pathname + "index.html" + url.search;
    } catch {
      return next();
    }
    next();
  };
}

export default defineConfig({
  plugins: [{
    name: "tcs-static-hero",
    transformIndexHtml(html) {
      return html.includes(heroToken)
        ? html.replace(heroToken, readFileSync(heroPath, "utf8").trim())
        : html;
    },
    configureServer(server) {
      server.watcher.add(heroPath);
      server.middlewares.use(nestedIndexMiddleware(publicRoot));
    },
    configurePreviewServer(server) {
      server.middlewares.use(nestedIndexMiddleware(distRoot));
    },
    handleHotUpdate({ file, server }) {
      if (file !== heroPath) return;
      server.ws.send({ type: "full-reload" });
      return [];
    }
  }],
  build: {
    rollupOptions: {
      input: {
        main: homePath,
        kursorAgent: agentPath
      }
    }
  }
});
