/* ===================================================================== state */
const LS = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private window */ } },
};
const S = { router: {}, online: false, ready: false, history: LS.get("pr71.history", []), events: LS.get("pr71.events", []) };
if (!Array.isArray(S.history)) S.history = [];
if (!Array.isArray(S.events)) S.events = [];
const R = () => S.router;
const dash = () => R().dashboard || {};
const net = () => R().internet || {};
const dbmOf = d => { const m = /-\d+/.exec(d?.strengthDbm || ""); return m ? +m[0] : null; };
/* With no service the router keeps its old network label and IP. The tells, checked against the modem:
   an empty band on 4G only, or a made-up -55 dBm at the lowest level on the other modes. */
const searching = d => (dbmOf(d) === -55 && Number(d.strengthLevel) <= 1) || (String(net().netType) === "2" && !(d.dashBand || "").trim());
/* The patched firmware turns mode 2 into LTE only, so on mode 2 the modem is on 4G or on nothing.
   On the other two modes the dashboard label can still say 4G, so it is limited to what the mode allows. */
function ratNow() {
  if (!S.online) return "none";
  const d = dash(), m = /([234])G\s*$/.exec(d.networkType || "");
  if (!m || d.issim === "false" || searching(d)) return "none";
  const mode = String(net().netType);
  if (mode === "0") return "2G";
  if (mode === "1") return "3G";                        // shown as 3G/2G: the router can't tell them apart
  return m[1] + "G";
}
const hasIp = () => { if (ratNow() === "none") return false; const ip = dash().ipAddress; return !!ip && ip !== "0.0.0.0" && !ip.startsWith("192.168."); };
const netLabel = () => (dash().networkType || "").replace(/\s+[234]G\s*$/, "").trim();
/* Who the SIM belongs to. The router fills the APN's MCC and MNC from the SIM; the network label is the
   live name, or the APN profile name while that is still loading. Cirkle (Airtel) SIMs use Robi's network. */
const MNC = { 1: "gp", 2: "robi", 3: "bl", 4: "tt", 7: "airtel" };
const BRANDS = [["gp", /grameen|skitto|^gp\b/i], ["airtel", /airtel|cirkle|circle/i], ["robi", /robi/i], ["bl", /banglalink|^bl\b|^blweb/i], ["tt", /teletalk|^tt\b/i]];
function simOperator() {
  if (dash().issim === "false") return null;
  const a = R().apn || {}, label = netLabel();
  const bySim = a.mApnmcc === "470" ? MNC[+a.mApnmnc] : null;
  const byName = BRANDS.find(([, re]) => re.test(label))?.[0];
  if (bySim === "airtel" && byName === "robi") return "airtel";
  // a live name that disagrees with a left-over APN profile is the newer fact
  return (ratNow() !== "none" && byName) || bySim || byName || null;
}
const operatorName = () => { const op = simOperator(); return op ? OPS[op][0] : netLabel() || "Unknown operator"; };
/* "2.264GB" from the router reads as "2.26 GB" */
const units = v => String(v ?? "").replace(/^([\d.]+)\s*([A-Za-z/]+)$/, (_, n, u) => `${+(+n).toFixed(2)} ${u === "K" ? "KB" : u === "M" ? "MB" : u === "G" ? "GB" : u}`);
function quality(dbm) {
  if (dbm == null) return "No signal";
  if (dbm >= -85) return "Excellent";
  if (dbm >= -95) return "Good";
  if (dbm >= -105) return "Fair";
  return "Poor";
}
const devicesList = () => { const d = R().devices?.Items; return Array.isArray(d) ? d : d ? [d] : []; };
const ratName = r => r === "3G" ? "3G/2G" : r;
function ratLabel() {
  const rat = ratNow();
  if (rat !== "none") return ratName(rat);
  if (!S.online) return "Offline";
  return dash().issim === "false" ? "No SIM" : "No service";
}
function paintRat(el) {
  const label = ratLabel(), rat = ratNow();
  if (el.textContent === label) return;
  el.textContent = label;
  el.dataset.rat = rat;
  el.classList.toggle("none", rat === "none");
  el.classList.toggle("wide", rat === "3G");
  el.classList.remove("flip"); void el.offsetWidth; el.classList.add("flip");
}

/* ===================================================================== pages */
const PAGES = {};
const PARITY = {};
const modeSeg = id => `<div class="seg" id="${id}" role="group" aria-label="Network mode">
  <button data-m="2">4G only</button><button data-m="1">3G and 2G</button><button data-m="0">2G only</button></div>`;
function bindMode(id) {
  $$(`#${id} button`).forEach(b => b.addEventListener("click", () => {
    if (b.getAttribute("aria-pressed") === "true") return;
    const all = $$(`#${id} button`);
    all.forEach(x => x.disabled = true);
    run(null, async () => { await API.network({ mode: +b.dataset.m }); await poll(); }, `Network mode: ${b.textContent}. The connection drops while it switches.`)
      .finally(() => { all.forEach(x => x.disabled = false); update(); });
  }));
}
const paintMode = id => $$(`#${id} button`).forEach(b => b.setAttribute("aria-pressed", String(b.dataset.m === String(net().netType))));
const MODE_HELP = {
  2: "Locked to 4G. The router never falls back to 3G or 2G. Where there is no 4G, there is no connection.",
  1: "4G is off. The router uses 3G, or 2G where there is no 3G. It does not report which one.",
  0: "The router uses 2G only.",
};
function bindSwitch(id, fn, on, off) {
  const inp = document.getElementById(id);
  inp.addEventListener("change", async () => {
    inp.dataset.busy = "1"; inp.disabled = true;
    await run(null, async () => { await fn(inp.checked); await poll(); }, inp.checked ? on : off);
    delete inp.dataset.busy; inp.disabled = false;
    inp.blur(); update();
  });
}

/* ---------------- overview ---------------- */
PAGES.overview = {
  title: "Overview",
  once: ["wifi", "apn", "traffic", "devices"], live: ["traffic", "devices"],
  render(el) {
    el.innerHTML = `
      <h1 class="sr">Overview</h1>
      <div class="status">
        <div class="rat none" id="ovRat" aria-live="polite">…</div>
        <div class="who">
          <h2 id="ovOp"></h2>
          <p id="ovLine"></p>
          <div class="scale">
            <div class="scale-head"><span>Signal</span><span class="reading" id="ovDbm">—</span></div>
            <div class="track" aria-hidden="true"><i></i><i></i><i></i><i></i><span class="marker" id="ovMarker" style="left:0"></span></div>
            <div class="ticks" aria-hidden="true"><span>Poor</span><span>Fair</span><span>Good</span><span>Excellent</span></div>
          </div>
        </div>
        <div class="quick">
          <div class="label" id="ovModeL">Network mode</div>
          ${modeSeg("ovSeg")}
          <p class="help" id="ovModeHelp"></p>
        </div>
      </div>

      <section class="history">
        <div class="history-head"><h2>Network type, last hour</h2><span class="muted tnum" id="ovPct"></span></div>
        <div class="bar" id="ovBar"></div>
        <div class="axis"><span>1 hour ago</span><span>Now</span></div>
        <div class="legend">
          <span><i style="background:var(--n4)"></i>4G</span><span><i style="background:var(--n3)"></i>3G/2G</span>
          <span><i style="background:var(--n2)"></i>2G</span><span><i style="background:var(--nn)"></i>No service</span>
          <span class="faint">Recorded while this page is open. Lighter means a weaker signal.</span>
        </div>
      </section>

      <div class="facts">
        <section>
          <h2>Connection</h2>
          <dl class="list">
            <dt>Internet</dt><dd id="ovNet">—</dd>
            <dt>Mobile data</dt><dd id="ovData">—</dd>
            <dt>Roaming</dt><dd id="ovRoam">—</dd>
            <dt>Band</dt><dd id="ovBand">—</dd>
            <dt>SINR</dt><dd id="ovSinr">—</dd>
            <dt>WAN IP</dt><dd id="ovIp">—</dd>
            <dt>APN</dt><dd id="ovApn">—</dd>
          </dl>
        </section>
        <section>
          <h2>This router</h2>
          <dl class="list">
            <dt>Battery</dt><dd id="ovBatt">—</dd>
            <dt>Running for</dt><dd id="ovUp">—</dd>
            <dt>Wi-Fi</dt><dd id="ovWifi">—</dd>
            <dt>Wi-Fi devices</dt><dd id="ovDev">—</dd>
            <dt>Downloaded</dt><dd id="ovDown">—</dd>
            <dt>Uploaded</dt><dd id="ovUpl">—</dd>
            <dt>Speed now</dt><dd id="ovSpeed">—</dd>
          </dl>
        </section>
      </div>`;
    bindMode("ovSeg");
  },
  update() {
    const d = dash(), n = net(), rat = ratNow(), dbm = rat === "none" ? null : dbmOf(d);
    paintRat($("#ovRat"));
    setText("ovOp", S.online ? (rat === "none" ? ratLabel() : operatorName()) : "Router not reachable");
    setText("ovLine", S.online ? (rat === "none" ? "Waiting for the mobile network." : `${quality(dbm)} signal, ${hasIp() ? "connected to the internet" : "no internet connection"}`)
      : "Join the router's Wi-Fi or plug it in over USB.");
    const pct = dbm == null ? 0 : Math.max(0, Math.min(100, (dbm + 135) / 0.6));   // -135 to -75 dBm
    $("#ovMarker").style.left = `calc(${pct}% - 1px)`;
    $("#ovMarker").hidden = dbm == null;
    setText("ovDbm", dbm == null ? "—" : `${dbm} dBm`);
    paintMode("ovSeg");
    setText("ovModeHelp", MODE_HELP[n.netType]);
    renderHistory();
    const onOff = v => v === "true" ? "On" : v === "false" ? "Off" : "";
    setText("ovNet", S.online ? (hasIp() ? "Connected" : "Not connected") : "");
    setText("ovData", onOff(n.isDataOpen));
    setText("ovRoam", onOff(n.isRoaming));
    setText("ovBand", rat === "4G" ? (d.dashBand || "").trim() : "");
    setText("ovSinr", rat === "4G" ? `${(d.dashSinr || "").trim() || 0} dB` : "");
    setText("ovIp", hasIp() ? d.ipAddress : "");
    setText("ovApn", R().apn?.mApnapn);
    setText("ovBatt", d.batteryPercent);
    setText("ovUp", d.functionTimes);
    setText("ovWifi", R().wifi?.m__ip || d.wifihotname);
    setText("ovDev", `${devicesList().length || d.hotcount || 0} of ${R().wifi?.maxnum || 10}`);
    setText("ovDown", units(R().traffic?.m__ip));
    setText("ovUpl", units(R().traffic?.mac__address));
    setText("ovSpeed", units(R().traffic?.speed));
  },
};

/* 120 slots of 30 s. A slot with no sample stays empty: the page was closed. */
function renderHistory() {
  const bar = $("#ovBar"), t0 = now() - 3600, N = 120, slots = new Array(N).fill(null);
  for (const h of S.history) {
    const i = Math.floor((h.t - t0) / 30);
    if (i >= 0 && i < N) slots[i] = h;
  }
  const col = { "4G": "var(--n4)", "3G": "var(--n3)", "2G": "var(--n2)" };
  const depth = dbm => dbm == null ? .6 : Math.max(.4, Math.min(1, (dbm + 130) / 45));
  bar.innerHTML = slots.map(h => h
    ? `<i style="background:${col[h.r] || "var(--nn)"};opacity:${h.r === "none" ? 1 : depth(h.d).toFixed(2)}" title="${new Date(h.t * 1000).toLocaleTimeString()}, ${h.r === "none" ? "no service" : esc(ratName(h.r))}${h.d != null ? ", " + esc(h.d) + " dBm" : ""}"></i>`
    : "<i></i>").join("");
  const seen = S.history.filter(h => h.t >= t0), on = seen.filter(h => h.r === "4G").length;
  setText("ovPct", seen.length ? `${Math.round(100 * on / seen.length)}% on 4G` : "");
}

/* ---------------- mobile network ---------------- */
PAGES.mobile = {
  title: "Mobile network",
  once: ["apn", "clock"], live: ["clock"],
  render(el) {
    el.innerHTML = head("Mobile network", "Network mode, data connection, access point and SIM.") +
      group("Network mode", `
        <div class="row stack">
          <div><div class="label">Allowed networks</div><div class="help" id="mbModeHelp"></div></div>
          ${modeSeg("mbSeg")}
        </div>`) +
      group("Data connection", `
        ${row("Mobile data", sw("mbData", "Mobile data"), "Turns the internet connection on or off.")}
        ${row("Data roaming", sw("mbRoam", "Data roaming"), "Use data on other operators' networks. Roaming can be expensive.")}
      `) +
      `<div id="mbApn"></div><div id="mbSim"></div>` +
      group("Network changes", `<div id="mbEvents"></div>`, "Switches seen while this page was open.");
    bindMode("mbSeg");
    bindSwitch("mbData", on => API.network({ data: on }), "Mobile data on", "Mobile data off");
    bindSwitch("mbRoam", on => API.network({ roaming: on }), "Data roaming on", "Data roaming off");
    PARITY.mobile.render();
  },
  update() {
    const n = net();
    paintMode("mbSeg");
    setText("mbModeHelp", MODE_HELP[n.netType]);
    setChecked("mbData", n.isDataOpen === "true");
    setChecked("mbRoam", n.isRoaming === "true");
    const name = r => r === "none" ? "No service" : esc(ratName(r));
    $("#mbEvents").innerHTML = S.events.length
      ? `<table><tbody>${S.events.map(e => `<tr><td><span class="tag" data-rat="${esc(e.from)}">${name(e.from)}</span> to <span class="tag" data-rat="${esc(e.to)}">${name(e.to)}</span></td><td class="act faint">${ago(e.t)}</td></tr>`).join("")}</tbody></table>`
      : empty("No changes yet");
    PARITY.mobile.update();
  },
};
