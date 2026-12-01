/* ===================================================================== data loading */
const SOURCES = {
  traffic: "jsonp_statistics", devices: "jsonp_device_management_all", wifi: "jsonp_uapxb_wlan_security_settings",
  usage: "jsonp_datausagestatus", apn: "jsonp_pin_apn_setting", lan: "jsonp_lan", clock: "jsonp_usbstatus1",
  macfilter: "jsonp_macfilterslist", locale: "jsonp_locale",
};
async function load(keys) {
  for (const k of keys || []) {
    try { const v = await router(SOURCES[k]); if (v && typeof v === "object") S.router[k] = v; } catch { /* keep the last value */ }
  }
}
let polling = null;
function poll() { return polling ||= doPoll().finally(() => { polling = null; }); }
async function doPoll() {
  try {
    const d = await router("jsonp_dashboard") || {}, old = dash();
    // the router sometimes returns static fields empty; keep the last good value
    for (const k of ["sn", "imei", "dashIccid", "devVersion", "swVersion", "hwVersion", "macAddress"]) if (!d[k] && old[k]) d[k] = old[k];
    S.router.dashboard = d;
    const before = net().netType;
    S.router.internet = await router("jsonp_internetconn") || net();
    if (before != null && before !== net().netType) holdRadio(45);      // changed from another device
    // the APN profile names the SIM's operator: read it once, and again when the SIM changes
    const sim = `${d.issim} ${d.dashIccid || ""}`;
    if (S.sim !== sim || !S.router.apn) { await load(["apn"]); S.sim = sim; }
    S.online = true;
  } catch { S.online = false; }
  if (S.online && current) await load(PAGES[current].live);
  S.ready = true;
  await restoreMode();
  // history records the mobile network; a closed laptop or dropped Wi-Fi is not "no service"
  if (S.online) {
    const r = ratNow(), t = now(), last = S.history.at(-1);
    if (last && last.r !== r && t - last.t < 60) { S.events.unshift({ t, from: last.r, to: r }); S.events.length = Math.min(S.events.length, 30); LS.set("pr71.events", S.events); }
    S.history.push({ t: Math.round(t), r, d: r === "none" ? null : dbmOf(dash()) });
    S.history = S.history.filter(h => h.t >= t - 3600);
    LS.set("pr71.history", S.history);
  }
  update();
}

/* ===================================================================== shell */
let current = null, signedIn = false;
async function show(name) {
  if (!Object.hasOwn(PAGES, name)) name = "overview";
  current = name;
  const page = PAGES[name], el = $("#p-" + name);
  $$("#nav a").forEach(a => {
    if (a.getAttribute("href") === "#" + name) { a.setAttribute("aria-current", "page"); if (a.parentElement.scrollWidth > a.parentElement.clientWidth) a.parentElement.scrollTo({ left: a.offsetLeft - 60 }); }
    else a.removeAttribute("aria-current");
  });
  $$(".page").forEach(p => p.classList.toggle("active", p === el));
  document.title = `${page.title} · XTRA PR71`;
  scrollTo(0, 0);
  if (!el.dataset.ready) {
    el.innerHTML = head(page.title) + `<div class="rows">${skel()}</div>`;
    const missing = [...(S.ready ? [] : ["_"]), ...(page.once || []).filter(k => !S.router[k])];
    if (missing[0] === "_") await poll();
    await load(missing.filter(k => k !== "_"));
    if (el.dataset.ready) return;
    page.render(el);
    el.dataset.ready = "1";
  } else page.enter?.();
  update();
}

function update() {
  if (!S.ready) return;
  if (!signedIn) {
    paintRat($("#siRat"));
    const rat = ratNow();
    setText("siOp", S.online ? (rat === "none" ? "XTRA PR71" : operatorName()) : "Router not reachable");
    setText("siLine", S.online ? `${rat === "none" ? "Waiting for the mobile network" : quality(dbmOf(dash())) + " signal"}, battery ${dash().batteryPercent || "unknown"}` : "Join the router's Wi-Fi or plug it in over USB.");
    return;
  }
  $("#led").className = "led " + (S.online ? "on" : "off");
  setText("ledText", S.online ? "Router connected" : "Router not reachable");
  const rat = ratNow();
  setText("devSub", S.online ? (rat === "none" ? ratLabel() : `${operatorName()}, ${ratName(rat)}`) : "Offline");
  if (current && $("#p-" + current).dataset.ready) PAGES[current].update?.();
}

function enter() {
  signedIn = true;
  $("#signin").hidden = true; $("#app").hidden = false;
  show(location.hash.slice(1) || "overview");
}
function leave() {
  try { sessionStorage.removeItem("pr71.in"); } catch { /* private window */ }
  location.hash = ""; location.reload();
}

$$("#nav a").forEach(a => a.insertAdjacentHTML("afterbegin", icon(a.dataset.icon)));
$("#siEye").innerHTML = icon("eye");
$("#siEye").onclick = e => { const p = $("#siPass"), on = p.type === "password"; p.type = on ? "text" : "password"; e.currentTarget.setAttribute("aria-pressed", String(on)); };
$("#signOut").onclick = leave;
$("#siForm").addEventListener("submit", async ev => {
  ev.preventDefault();
  const err = $("#siErr"), btn = $("#siGo"), user = $("#siUser").value.trim(), pass = $("#siPass").value;
  const fail = m => { err.textContent = m; err.hidden = false; $("#siPass").setAttribute("aria-invalid", "true"); $("#siPass").focus(); };
  err.hidden = true; $("#siPass").removeAttribute("aria-invalid");
  if (!user || !pass) return fail("Enter the username and password.");
  btn.disabled = true; btn.setAttribute("aria-busy", "true");
  try {
    if (!await API.login(user, pass)) return fail("Wrong username or password.");
    try { sessionStorage.setItem("pr71.in", "1"); } catch { /* private window */ }
    enter();
  } catch (e) { fail(e.message); }
  finally { btn.disabled = false; btn.removeAttribute("aria-busy"); }
});
window.addEventListener("hashchange", () => { if (signedIn) show(location.hash.slice(1)); });
document.addEventListener("visibilitychange", () => { if (!document.hidden) poll(); });

let remembered = false;
try { remembered = sessionStorage.getItem("pr71.in") === "1"; } catch { /* private window */ }
if (remembered) enter();
else { $("#signin").hidden = false; $("#siPass").focus(); poll(); }
setInterval(() => { if (!document.hidden) poll(); }, 5000);
