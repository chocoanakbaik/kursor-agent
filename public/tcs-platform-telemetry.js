(() => {
  "use strict";
  const BASE_DOMAIN = "thechocostudios.bond";
  const COLLECTOR = "https://jzatbvxpclwbkjflkyan.supabase.co/functions/v1/tcs-platform-edge/telemetry";
  const VISITOR_COOKIE = "_tcs_v_8d1c7e4a";
  const SESSION_COOKIE = "_tcs_s_35baf190";
  const host = location.hostname.toLowerCase();
  if (host !== BASE_DOMAIN && !host.endsWith("." + BASE_DOMAIN)) return;
  const ignoredPrefixes = ["/admin", "/reset-password", "/kontributor", "/quarantined"];
  if (ignoredPrefixes.some(prefix => location.pathname === prefix || location.pathname.startsWith(prefix + "/"))) return;

  function randomId() {
    if (globalThis.crypto && typeof crypto.randomUUID === "function") return crypto.randomUUID();
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    bytes[6] = (bytes[6] & 15) | 64;
    bytes[8] = (bytes[8] & 63) | 128;
    const hex = Array.from(bytes, value => value.toString(16).padStart(2, "0"));
    return hex.slice(0, 4).join("") + "-" + hex.slice(4, 6).join("") + "-" +
      hex.slice(6, 8).join("") + "-" + hex.slice(8, 10).join("") + "-" + hex.slice(10).join("");
  }
  function readCookie(name) {
    const prefix = name + "=";
    const entry = document.cookie.split(";").map(part => part.trim()).find(part => part.startsWith(prefix));
    return entry ? decodeURIComponent(entry.slice(prefix.length)) : "";
  }
  function writeCookie(name, value, maxAge) {
    document.cookie = name + "=" + encodeURIComponent(value) +
      "; Domain=." + BASE_DOMAIN + "; Path=/; Max-Age=" + maxAge + "; Secure; SameSite=Lax";
  }

  let visitorId = readCookie(VISITOR_COOKIE);
  if (!/^[0-9a-f-]{36}$/i.test(visitorId)) {
    visitorId = randomId();
    writeCookie(VISITOR_COOKIE, visitorId, 31536000);
  }

  let sessionId = readCookie(SESSION_COOKIE);
  if (!/^[0-9a-f-]{36}$/i.test(sessionId)) sessionId = randomId();
  let sending = false;

  function sendPageView() {
    if (sending || document.visibilityState === "prerender") return;
    sending = true;
    writeCookie(SESSION_COOKIE, sessionId, 1800);
    const payload = {
      visitorId,
      sessionId,
      path: location.pathname,
      referrer: document.referrer || ""
    };
    fetch(COLLECTOR, {
      method: "POST",
      mode: "cors",
      credentials: "omit",
      keepalive: true,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    }).catch(() => {}).finally(() => { sending = false; });
  }

  const originalPushState = history.pushState;
  history.pushState = function(...args) {
    originalPushState.apply(this, args);
    sendPageView();
  };
  const originalReplaceState = history.replaceState;
  history.replaceState = function(...args) {
    originalReplaceState.apply(this, args);
    sendPageView();
  };
  addEventListener("popstate", sendPageView);
  if (document.readyState === "loading") addEventListener("DOMContentLoaded", sendPageView, { once: true });
  else sendPageView();
})();