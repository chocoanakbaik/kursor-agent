import { next } from "@vercel/functions";

const BASE_DOMAIN = "thechocostudios.bond";
const STATUS_ENDPOINT = "https://jzatbvxpclwbkjflkyan.supabase.co/functions/v1/tcs-platform-edge/tenant-status";
const CACHE_TTL_MS = 5000;
const statusCache = new Map();

function resolveSubdomain(hostHeader) {
  const host = String(hostHeader || "").split(":")[0].toLowerCase();
  if (host === BASE_DOMAIN) return "root";
  if (host === "www." + BASE_DOMAIN) return "www";
  if (!host.endsWith("." + BASE_DOMAIN)) return null;
  const label = host.slice(0, -(BASE_DOMAIN.length + 1));
  if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)) return null;
  if (label === "admin") return null;
  return label;
}

async function getTenantStatus(subdomain, secret) {
  const cached = statusCache.get(subdomain);
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) return cached.value;

  const url = new URL(STATUS_ENDPOINT);
  url.searchParams.set("subdomain", subdomain);
  const response = await fetch(url, {
    method: "GET",
    headers: { "x-tcs-edge-secret": secret, accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(3500),
  });
  if (!response.ok) throw new Error("tenant_status_unavailable");
  const data = await response.json();
  if (!["active", "flagged", "frozen", "suspended"].includes(data.status)) {
    throw new Error("tenant_status_invalid");
  }
  statusCache.set(subdomain, { at: Date.now(), value: data });
  return data;
}

function blockedResponse(status, title, message) {
  return new Response(
    "<!doctype html><html lang=\"id\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>" +
      title +
      "</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#11100e;color:#f4eee4;font:16px/1.7 system-ui,sans-serif;padding:24px}main{max-width:600px;text-align:center}small{letter-spacing:.18em;color:#d8bd8d}h1{font-size:clamp(26px,5vw,40px);line-height:1.2}p{color:#b9b1a4}</style></head><body><main><small>THE CHOCO STUDIOS</small><h1>" +
      title +
      "</h1><p>" +
      message +
      "</p></main></body></html>",
    {
      status,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store, max-age=0",
        "X-Robots-Tag": "noindex, nofollow",
      },
    },
  );
}

export default async function proxy(request) {
  const host = request.headers.get("x-forwarded-host") || request.headers.get("host") || new URL(request.url).host;
  const subdomain = resolveSubdomain(host);
  if (!subdomain) return next();

  const secret = process.env.TCS_EDGE_STATUS_SECRET || "";
  if (secret.length < 48) {
    return blockedResponse(503, "Status layanan belum dapat diverifikasi", "Pengelola situs sedang mengaktifkan koneksi pemantauan platform.");
  }

  let tenant;
  try {
    tenant = await getTenantStatus(subdomain, secret);
  } catch {
    statusCache.delete(subdomain);
    return blockedResponse(503, "Layanan sementara tidak tersedia", "Status situs belum dapat diverifikasi. Coba kembali beberapa saat lagi.");
  }

  if (tenant.status === "suspended") {
    return blockedResponse(451, "Layanan dinonaktifkan", "Akses publik ke situs ini sedang dinonaktifkan oleh pengelola platform.");
  }

  if (tenant.status === "frozen" && !["GET", "HEAD", "OPTIONS"].includes(request.method.toUpperCase())) {
    return new Response(JSON.stringify({ ok: false, error: "tenant_frozen", message: "Situs sedang dalam mode read-only." }), {
      status: 423,
      headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store, max-age=0" },
    });
  }

  return next();
}
