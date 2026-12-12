const API = "http://127.0.0.1:4174";
const $ = (selector) => document.querySelector(selector);
const controls = [
  "#stop-session", "#move-pointer", "#click-coordinate", "#click-target",
  "#scroll-down", "#scroll-up", "#refresh-state", "#capture-screen", "#drag-pointer", "#select-area"
];

function log(message, type = "info") {
  const list = $("#action-log");
  if (list.querySelector(".empty")) list.replaceChildren();
  const item = document.createElement("li");
  item.className = type;
  item.textContent = new Date().toLocaleTimeString("id-ID") + "  " + message;
  list.prepend(item);
  while (list.children.length > 30) list.lastElementChild.remove();
}

async function request(path, body) {
  const response = await fetch(API + path, {
    method: body === undefined ? "GET" : "POST",
    headers: body === undefined ? {} : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || "Request failed (" + response.status + ")");
  return payload;
}

function setSessionActive(active) {
  $("#session-state").textContent = active ? "Browser aktif" : "Tidak aktif";
  $("#session-state").classList.toggle("active", active);
  controls.forEach((selector) => { $(selector).disabled = !active; });
  $("#start-session").disabled = active;
}

function metric(label, value) {
  const wrapper = document.createElement("div");
  const caption = document.createElement("span");
  const strong = document.createElement("strong");
  caption.textContent = label;
  strong.textContent = value;
  wrapper.append(caption, strong);
  return wrapper;
}

function renderState(state) {
  setSessionActive(Boolean(state.running));
  $("#connection-dot").classList.add("online");
  $("#connection-label").textContent = "API terhubung";
  $("#page-title").textContent = state.title || "Halaman aktif";
  $("#page-url").textContent = state.url || "—";
  $("#page-url").href = state.url || "#";
  $("#metrics").replaceChildren(
    metric("Layar", state.screen.width + " × " + state.screen.height + " CSS · DPR " + state.viewport.dpr),
    metric("Viewport", state.viewport.width + " × " + state.viewport.height),
    metric("Dokumen", state.document.width + " × " + state.document.height),
    metric("Posisi pointer", state.pointer.x + ", " + state.pointer.y)
  );
  const list = $("#target-list");
  list.replaceChildren();
  const targets = state.interactiveElements || [];
  if (!targets.length) {
    const empty = document.createElement("p");
    empty.className = "empty";
    empty.textContent = "Tidak ada elemen interaktif yang terlihat.";
    list.append(empty);
    return;
  }
  targets.forEach((target) => {
    const button = document.createElement("button");
    button.className = "target-item";
    const name = document.createElement("strong");
    const meta = document.createElement("span");
    name.textContent = target.label || "(tanpa nama)";
    meta.textContent = target.role + " · " + (target.href || (target.rect.x + ", " + target.rect.y));
    button.append(name, meta);
    button.addEventListener("click", async () => {
      $("#target-name").value = target.label;
      $("#target-role").value = target.role;
      try {
        const result = await request("/api/target/click", { role: target.role, name: target.label });
        renderState(result.state);
        log("Klik " + target.role + ": " + (target.label || "elemen tanpa nama"), "success");
      } catch (error) {
        log(error.message, "error");
      }
    });
    list.append(button);
  });
}

async function refresh() {
  const state = await request("/api/state");
  renderState(state);
  return state;
}

async function runAction(path, body, label) {
  try {
    const result = await request(path, body);
    if (result.state) renderState(result.state);
    else if (result.candidates) log("Area cocok dengan " + result.candidates.length + " elemen.", "success");
    else await refresh();
    log(label, "success");
    return result;
  } catch (error) {
    log(error.message, "error");
    throw error;
  }
}

$("#start-session").addEventListener("click", async () => {
  try {
    const result = await request("/api/session/start", { url: $("#target-url").value.trim() });
    renderState(result);
    log("Browser Chromium dibuka dan halaman TCS dimuat.", "success");
  } catch (error) {
    log(error.message, "error");
  }
});

$("#stop-session").addEventListener("click", async () => {
  try {
    await request("/api/session/stop", {});
    setSessionActive(false);
    $("#page-title").textContent = "Sesi browser ditutup";
    $("#page-url").textContent = "—";
    $("#target-list").replaceChildren();
    $("#browser-screenshot").hidden = true;
    $("#screenshot-empty").hidden = false;
    log("Sesi browser ditutup.", "success");
  } catch (error) {
    log(error.message, "error");
  }
});

$("#move-pointer").addEventListener("click", () => runAction(
  "/api/cursor/move",
  { x: Number($("#pointer-x").value), y: Number($("#pointer-y").value) },
  "Pointer dipindahkan ke koordinat tujuan."
));

$("#click-coordinate").addEventListener("click", () => runAction(
  "/api/cursor/click",
  { x: Number($("#pointer-x").value), y: Number($("#pointer-y").value) },
  "Klik pointer dikirim ke browser."
));

$("#click-target").addEventListener("click", async () => {
  const name = $("#target-name").value.trim();
  if (!name) {
    log("Isi nama elemen yang akan diklik.", "error");
    return;
  }
  const role = $("#target-role").value;
  await runAction("/api/target/click", role ? { role, name } : { text: name }, "Target " + name + " diklik.");
});

$("#scroll-down").addEventListener("click", () => runAction(
  "/api/scroll", { deltaY: Math.abs(Number($("#scroll-delta").value) || 560) }, "Input wheel ke bawah dikirim."
));

$("#scroll-up").addEventListener("click", () => runAction(
  "/api/scroll", { deltaY: -Math.abs(Number($("#scroll-delta").value) || 560) }, "Input wheel ke atas dikirim."
));

$("#drag-pointer").addEventListener("click", () => runAction(
  "/api/drag",
  {
    from: { x: Number($("#drag-from-x").value), y: Number($("#drag-from-y").value) },
    to: { x: Number($("#drag-to-x").value), y: Number($("#drag-to-y").value) },
    autoScroll: true
  },
  "Drag pointer selesai."
));

$("#select-area").addEventListener("click", () => runAction(
  "/api/select",
  {
    from: { x: Number($("#drag-from-x").value), y: Number($("#drag-from-y").value) },
    to: { x: Number($("#drag-to-x").value), y: Number($("#drag-to-y").value) },
    mode: $("#selection-mode").value,
    autoScroll: true
  },
  "Hit testing area seleksi selesai."
));

$("#refresh-state").addEventListener("click", async () => {
  try {
    await refresh();
    log("Kondisi halaman dibaca ulang.");
  } catch (error) {
    log(error.message, "error");
  }
});

$("#capture-screen").addEventListener("click", async () => {
  try {
    const result = await request("/api/screenshot");
    $("#browser-screenshot").src = "data:image/png;base64," + result.image;
    $("#browser-screenshot").hidden = false;
    $("#screenshot-empty").hidden = true;
    log("Tangkapan layar browser diperbarui.");
  } catch (error) {
    log(error.message, "error");
  }
});

$("#clear-log").addEventListener("click", () => {
  const item = document.createElement("li");
  item.className = "empty";
  item.textContent = "Belum ada tindakan.";
  $("#action-log").replaceChildren(item);
});

async function checkConnection() {
  try {
    const health = await request("/health");
    $("#connection-dot").classList.toggle("online", health.ok);
    $("#connection-label").textContent = health.ok ? "API terhubung" : "API tidak aktif";
    if (health.running) await refresh();
  } catch {
    $("#connection-dot").classList.remove("online");
    $("#connection-label").textContent = "Jalankan npm run agent";
  }
}
checkConnection();
