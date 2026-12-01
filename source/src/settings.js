/* ---------------- data usage ---------------- */
PAGES.usage = {
  title: "Data usage",
  once: ["traffic", "usage"], live: ["traffic", "usage"],
  render(el) {
    el.innerHTML = head("Data usage", "Traffic counted by the router since the counters were last reset.") +
      group("Traffic", `
        ${valueRow("Downloaded", "usDown")}
        ${valueRow("Uploaded", "usUp")}
        ${valueRow("Total", "usTotal")}
        ${valueRow("Current speed", "usSpeed")}
        <div class="row actions"><button class="btn danger" id="usClear">Reset counters</button></div>
      `) + `<div id="usLimit"></div>`;
    armed($("#usClear"), "Confirm reset", b => run(b, async () => { await router("triffic_clear"); await poll(); }, "Traffic counters reset"));
    PARITY.usage?.render();
  },
  update() {
    const t = R().traffic || {};
    setText("usDown", units(t.m__ip)); setText("usUp", units(t.mac__address)); setText("usTotal", units(t.sumstatis)); setText("usSpeed", units(t.speed));
    PARITY.usage?.update?.();
  },
};

/* ---------------- wifi ---------------- */
PAGES.wifi = {
  title: "Wi-Fi",
  once: ["wifi", "macfilter", "locale"],
  render(el) {
    el.innerHTML = head("Wi-Fi", "The network your phones and laptops join. Saving restarts Wi-Fi, so connected devices drop for a moment and rejoin.") +
      `<div id="wfMain">${group("Network", skel())}</div><div id="wfMac"></div>`;
    PARITY.wifi?.render();
  },
  update() {
    if (!$("#wfName") && R().wifi) PARITY.wifi?.fill?.();
  },
};

/* ---------------- devices ---------------- */
PAGES.devices = {
  title: "Devices",
  once: ["devices", "lan", "macfilter"], live: ["devices"],
  render(el) {
    el.innerHTML = head("Devices", "Phones and computers connected to the router's Wi-Fi.") +
      group("Connected now", `<div id="dvList">${skel()}</div>`) + `<div id="dvDhcp"></div>`;
    PARITY.devices?.render();
  },
  update() {
    const list = devicesList();
    if (PARITY.devices?.list) return PARITY.devices.list(list);
    $("#dvList").innerHTML = list.length
      ? `<table><thead><tr><th>IP address</th><th>MAC address</th></tr></thead><tbody>${list.map(x => `<tr><td class="mono">${esc(x.m__ip)}</td><td class="mono">${esc(x.mac__address)}</td></tr>`).join("")}</tbody></table>`
      : empty("No devices connected", "Devices appear here as soon as they join the Wi-Fi.");
    PARITY.devices?.update?.();
  },
};

/* ---------------- contacts (filled by parity) ---------------- */
PAGES.contacts = {
  title: "Contacts",
  render(el) {
    el.innerHTML = head("Contacts", "Phone book stored on the router.") + `<div id="ctMain">${group("Contacts", skel())}</div>`;
    PARITY.contacts?.render();
  },
  enter() { PARITY.contacts.load(1); },
};

/* ---------------- system ---------------- */
PAGES.system = {
  title: "System",
  once: ["clock"], live: ["clock"],
  render(el) {
    el.innerHTML = head("System", "Router details, administration and power.") +
      group("About this router", `
        ${valueRow("Model", "syModel")}
        ${valueRow("Chip", "syChip")}
        ${valueRow("Firmware", "syFw")}
        ${valueRow("Hardware", "syHw")}
        ${valueRow("Serial number", "sySn")}
        ${valueRow("IMEI", "syImei")}
        ${valueRow("MAC address", "syMac")}
      `) + `<div id="syAdmin"></div><div id="syTime"></div><div id="syFw2"></div>` +
      group("Power", `
        ${row("Restart", `<button class="btn danger" id="syReboot">${icon("refresh")}Restart</button>`, "Internet stops for about a minute.")}
        <div id="syPowerOff"></div>
      `);
    armed($("#syReboot"), "Confirm restart", b => run(b, () => API.power("jsonp_reset"), "Restarting. The router is back in about a minute."));
    PARITY.system?.render();
  },
  update() {
    const d = dash();
    setText("syModel", `Banglalink XTRA PR71 (${d.devVersion || "MIFI_8310"})`);
    setText("syChip", "Unisoc UIS8310");
    setText("syFw", d.swVersion); setText("syHw", d.hwVersion); setText("sySn", d.sn);
    setText("syImei", d.imei); setText("syMac", d.macAddress);
    PARITY.system?.update?.();
  },
};
/* ===================================================================== parity with the stock web UI */
const none = v => (v == null || v === "None" ? "" : v);
const inputVal = id => document.getElementById(id).value.trim();
const select = (id, opts, cur) => `<select class="input" id="${id}">${opts.map(([v, t]) => `<option value="${esc(v)}"${String(v) === String(cur) ? " selected" : ""}>${esc(t)}</option>`).join("")}</select>`;

/* ---------- mobile: APN + SIM ---------- */
PARITY.mobile = {
  render() {
    $("#mbApn").innerHTML = group("Access point (APN)", skel(), "Your operator's settings for the data connection. Change these only if your operator tells you to.");
    $("#mbSim").innerHTML = group("SIM", `
      ${valueRow("Operator", "simOp")}
      ${valueRow("SIM serial (ICCID)", "simIccid")}
      ${row("Use eSIM", sw("simEsim", "Use eSIM"), "Switches between the built-in eSIM and the physical SIM card. The connection drops while it switches.")}
      ${formRow("Unlock with PIN", `<input class="input short" id="simPin" inputmode="numeric" maxlength="8" autocomplete="off" placeholder="PIN"><button class="btn secondary" id="simPinBtn">Unlock</button>`, "Only needed if the SIM is locked with a PIN.")}
    `);
    const esim = $("#simEsim");
    esim.addEventListener("change", async () => {
      esim.dataset.busy = "1";
      await run(null, async () => { await API.esim(esim.checked); await poll(); }, esim.checked ? "Switched to eSIM" : "Switched to the SIM card");
      delete esim.dataset.busy;
    });
    $("#simPinBtn").onclick = e => run(e.currentTarget, async () => { await API.simPin(inputVal("simPin")); $("#simPin").value = ""; }, "SIM unlocked");
    this.loadApn();
  },
  async loadApn() {
    let a;
    try { a = R().apn || await router("jsonp_pin_apn_setting") || {}; } catch (e) { $("#mbApn .rows").innerHTML = empty("Couldn't read the APN", esc(e.message)); return; }
    if (a.m__ip === "false") { $("#mbApn .rows").innerHTML = empty("No SIM card", "Insert a SIM card to set up the access point."); return; }
    const proto = [["IPV4", "IPv4"], ["IPV6", "IPv6"], ["IPV4/IPV6", "IPv4 and IPv6"]];
    const p = a.mApnp === "IPV4V6" ? "IPV4/IPV6" : a.mApnp, rp = a.mApnrp === "IPV4V6" ? "IPV4/IPV6" : a.mApnrp;
    const f = (id, label, key, extra = "") => formRow(label, `<input class="input" id="apn_${id}" maxlength="31" value="${esc(none(a[key]))}" ${extra}>`);
    $("#mbApn .rows").innerHTML = `
      ${f("name", "Profile name", "mApnname")}
      ${f("apn", "APN", "mApnapn")}
      ${f("user", "Username", "mApnuser", 'autocomplete="off"')}
      ${f("pass", "Password", "mApnpassword", 'type="password" autocomplete="new-password"')}
      ${formRow("Authentication", select("apn_auth", [["0", "None"], ["1", "PAP"], ["2", "CHAP"], ["3", "PAP or CHAP"]], a.mApnauthtype))}
      ${formRow("Protocol", select("apn_proto", proto, p))}
      ${formRow("Roaming protocol", select("apn_rproto", proto, rp))}
      <details class="row stack"><summary class="label" style="cursor:pointer">More settings</summary>
        <div class="rows" style="margin-top:10px">
          ${f("mcc", "Country code (MCC)", "mApnmcc", 'inputmode="numeric"')}
          ${f("mnc", "Network code (MNC)", "mApnmnc", 'inputmode="numeric"')}
          ${f("type", "APN type", "mApntype")}
          ${f("proxy", "Proxy", "mApnproxy")}
          ${f("port", "Proxy port", "mApnport", 'inputmode="numeric"')}
          ${f("server", "Server", "mApnserver")}
          ${f("mmsc", "MMSC", "mApnmmsc")}
          ${f("mmsproxy", "MMS proxy", "mApnmmsproxy")}
          ${f("mmsport", "MMS port", "mApnmmsport", 'inputmode="numeric"')}
          ${f("mvno", "MVNO type", "Apnmvnotype")}
        </div>
      </details>
      <div class="row actions"><button class="btn" id="apnSave">Save APN</button></div>`;
    $("#apnSave").onclick = e => run(e.currentTarget, () => API.apn({
      mApnname: inputVal("apn_name"), mApnapn: inputVal("apn_apn"), mApnuser: inputVal("apn_user"), mApnpassword: inputVal("apn_pass"),
      mApnauthtype: inputVal("apn_auth"), protocol: inputVal("apn_proto"), roamProtocol: inputVal("apn_rproto"),
      mApnmcc: inputVal("apn_mcc"), mApnmnc: inputVal("apn_mnc"), mApntype: inputVal("apn_type"), mApnproxy: inputVal("apn_proxy"),
      mApnport: inputVal("apn_port"), mApnserver: inputVal("apn_server"), mApnmmsc: inputVal("apn_mmsc"),
      mApnmmsproxy: inputVal("apn_mmsproxy"), mApnmmsport: inputVal("apn_mmsport"), Apnmvnotype: inputVal("apn_mvno"),
    }), "APN saved. The router reconnects with the new settings.");
  },
  update() {
    const d = dash();
    setText("simOp", operatorName());
    setText("simIccid", (d.dashIccid || "").replace(/F$/i, ""));
    setChecked("simEsim", R().clock?.isEsim === "true");
  },
};

/* ---------- usage: allowance ---------- */
PARITY.usage = {
  render() {
    $("#usLimit").innerHTML = group("Data allowance", `
      ${row("Limit data use", sw("dlOn", "Limit data use"), "Set the size of your data pack to track how much is left.")}
      ${formRow("Allowance", `<input class="input short" id="dlAmt" inputmode="decimal" maxlength="6" placeholder="0">
        <div class="seg" id="dlUnit"><button data-u="MB">MB</button><button data-u="GB" aria-pressed="true">GB</button></div>`)}
      ${valueRow("Allowance set", "dlTotal")}
      ${valueRow("Used", "dlUsed")}
      <div class="row actions"><button class="btn danger" id="dlClear">Reset used</button><button class="btn" id="dlSave">Save</button></div>
    `);
    $$("#dlUnit button").forEach(b => b.onclick = () => $$("#dlUnit button").forEach(x => x.setAttribute("aria-pressed", String(x === b))));
    $("#dlAmt").oninput = e => { e.target.value = e.target.value.replace(/[^\d.]/g, "").replace(/(\.\d?).*/, "$1"); };
    $("#dlSave").onclick = e => run(e.currentTarget, async () => {
      await API.dataLimit({ enabled: $("#dlOn").checked, amount: inputVal("dlAmt"), unit: $("#dlUnit [aria-pressed=true]").dataset.u });
      await poll();
    }, "Data allowance saved");
    armed($("#dlClear"), "Confirm reset", b => run(b, async () => { await router("jsonp_datausageclear"); await poll(); }, "Used data reset to zero"));
    this.first = true;
  },
  update() {
    const g = R().usage || {};
    if (this.first && g.dataLimit != null) { setChecked("dlOn", Number(g.dataLimit) !== 0); this.first = false; }
    setText("dlTotal", Number(g.dataLimit) ? units(g.allowanceData) : "Not set");
    setText("dlUsed", units(g.totalUsed));
  },
};

/* ---------- wifi: network + MAC filter ---------- */
PARITY.wifi = {
  render() { if (R().wifi) this.fill(); },
  fill() {
    const w = R().wifi || {}, max = +(R().locale?.default_maxnum || 10);
    $("#wfMain").innerHTML = group("Network", `
      ${formRow("Network name", `<input class="input" id="wfName" maxlength="32" autocomplete="off" value="${esc(w.m__ip)}">`)}
      ${formRow("Password", `<input class="input" id="wfPass" type="password" maxlength="60" autocomplete="new-password" value="${esc(w.mac__address)}"><button class="btn ghost icon" id="wfEye" aria-label="Show password">${icon("eye")}</button>`, "8 to 60 characters. No spaces or quotes.")}
      ${row("Security", `<span class="value">WPA2-PSK</span>`)}
      ${formRow("Maximum devices", select("wfMax", Array.from({ length: max }, (_, i) => [i + 1, i + 1]), w.maxnum))}
      ${row("Hide network name", sw("wfHide", "Hide network name"), "Devices must type the name to join.")}
      <div class="row note" id="wfWeak" hidden></div>
      <div class="row actions"><button class="btn" id="wfSave">Save Wi-Fi</button></div>
    `);
    setChecked("wfHide", w.isHide === "true");
    const weak = /^(\d)\1+$|^(12345678|11223344|87654321|00000000|password|admin123)$/i.test(w.mac__address || "");
    if (weak) { $("#wfWeak").hidden = false; $("#wfWeak").textContent = "This password is easy to guess, and anyone on the Wi-Fi can open the router's settings without a login. Use a longer, random password."; }
    $("#wfEye").onclick = () => { const p = $("#wfPass"); p.type = p.type === "password" ? "text" : "password"; };
    $("#wfSave").onclick = e => run(e.currentTarget, async () => {
      await API.wifi({ ssid: inputVal("wfName"), password: $("#wfPass").value, maxcount: +inputVal("wfMax"), hidden: $("#wfHide").checked });
    }, "Wi-Fi saved. Reconnect your devices with the new details.");
    this.renderMac();
  },
  renderMac(extra) {
    const m = R().macfilter || {};
    const macs = (m.allMac || "").split(",").map(s => s.trim()).filter(Boolean);
    if (extra && !macs.includes(extra)) macs.push(extra);
    const status = extra ? "2" : String(m.macStatus || "0");
    $("#wfMac").innerHTML = group("Blocked devices", `
      ${row("Block devices", sw("mfOn", "Block listed devices"), "Devices with these MAC addresses can't join the Wi-Fi.")}
      <div class="row stack" id="mfRows">
        ${macs.map((v, i) => this.macInput(v, i)).join("")}
        <div><button class="btn ghost" id="mfAdd">${icon("plus")}Add address</button></div>
      </div>
      <div class="row actions"><button class="btn" id="mfSave">Save blocked devices</button></div>
    `, "Up to 10 devices. Find a device's MAC address on the Devices page.");
    setChecked("mfOn", status === "2");
    $("#mfAdd").onclick = () => {
      const n = $$("#mfRows .mfi").length;
      if (n >= 10) return toast("You can block up to 10 devices.", true);
      $("#mfAdd").parentElement.insertAdjacentHTML("beforebegin", this.macInput("", n));
      $$("#mfRows .mfi").at(-1).focus();
    };
    $("#mfRows").addEventListener("click", e => { const b = e.target.closest("[data-rm]"); if (b) b.parentElement.remove(); });
    $("#mfSave").onclick = e => run(e.currentTarget, async () => {
      await API.macFilter({ status: $("#mfOn").checked ? 2 : 0, macs: $$("#mfRows .mfi").map(i => i.value) });
      await load(["macfilter"]); this.renderMac();
    }, "Blocked devices saved");
  },
  macInput: (v, i) => `<div class="ctl" style="display:flex;gap:8px"><input class="input mono mfi" maxlength="17" placeholder="aa:bb:cc:dd:ee:ff" value="${esc(v)}" aria-label="MAC address ${i + 1}"><button class="btn ghost icon" data-rm aria-label="Remove">${icon("trash")}</button></div>`,
};

/* ---------- devices: block button + DHCP ---------- */
PARITY.devices = {
  render() {
    const l = R().lan || {};
    const [, , x = "0", y = "1"] = (l.m__ip || "192.168.0.1").split(".");
    const last = ip => (ip || "").split(".")[3] || "";
    $("#dvDhcp").innerHTML = group("Address settings (DHCP)", `
      ${formRow("Router address", `<span>192.168.</span><input class="input short mono" id="dhX" inputmode="numeric" maxlength="3" value="${esc(x)}" aria-label="Third number"><span>.</span><input class="input short mono" id="dhY" inputmode="numeric" maxlength="3" value="${esc(y)}" aria-label="Fourth number">`)}
      ${formRow("Addresses given to devices", `<span>From .</span><input class="input short mono" id="dhS" inputmode="numeric" maxlength="3" value="${esc(last(l.ipstart))}" aria-label="Range start"><span>to .</span><input class="input short mono" id="dhE" inputmode="numeric" maxlength="3" value="${esc(last(l.ipend))}" aria-label="Range end">`)}
      <div class="row note">Saving restarts the router. If you change the router address, open this page at the new address.</div>
      <div class="row actions"><button class="btn danger" id="dhSave">Save and restart</button></div>
    `, "The router's own address and the range it hands out to connected devices.");
    armed($("#dhSave"), "Confirm restart", b => run(b, () => API.dhcp({
      third: inputVal("dhX"), router: inputVal("dhY"), start: inputVal("dhS"), end: inputVal("dhE"),
    }), r => `Saved. The router is restarting at ${r.newAddress}.`));
  },
  list(list) {
    const blocked = (R().macfilter?.allMac || "").toLowerCase();
    $("#dvList").innerHTML = list.length
      ? `<table><thead><tr><th>Device</th><th>IP address</th><th>MAC address</th><th></th></tr></thead><tbody>${list.map((x, i) => `
        <tr><td>Device ${i + 1}</td><td class="mono">${esc(x.m__ip)}</td><td class="mono">${esc(x.mac__address)}</td>
        <td class="act">${blocked.includes((x.mac__address || "").toLowerCase()) ? `<span class="faint">Blocked</span>` : `<button class="btn ghost" data-block="${esc(x.mac__address)}">${icon("ban")}Block</button>`}</td></tr>`).join("")}</tbody></table>`
      : empty("No devices connected", "Devices appear here as soon as they join the Wi-Fi.");
    $$("[data-block]", $("#dvList")).forEach(b => b.onclick = () => {
      location.hash = "#wifi";
      const until = setInterval(() => { if (!$("#mfSave")) return; clearInterval(until); PARITY.wifi.renderMac(b.dataset.block); $("#mfSave").focus(); toast("Added to blocked devices. Select Save to apply."); }, 60);
    });
  },
};

/* ---------- contacts ---------- */
PARITY.contacts = {
  page: 1,
  render() {
    $("#ctMain").innerHTML = `
      <section class="group">
        <div class="history-head"><h2>Contacts <span class="faint tnum" id="ctCount"></span></h2>
          <div class="pager">
            <button class="btn ghost" id="ctDel" hidden>${icon("trash")}Delete</button>
            <button class="btn ghost icon" id="ctPrev" aria-label="Previous page">${icon("left")}</button>
            <span class="faint tnum" id="ctPage"></span>
            <button class="btn ghost icon" id="ctNext" aria-label="Next page">${icon("right")}</button>
          </div></div>
        <div class="rows" id="ctList">${skel()}</div>
      </section>` +
      group("Add a contact", `
        ${formRow("Name", `<input class="input" id="ctName" maxlength="20" autocomplete="off">`, "Up to 20 characters, no spaces.")}
        ${formRow("Phone number", `<input class="input" id="ctNum" inputmode="tel" maxlength="32" autocomplete="off">`)}
        <div class="row actions"><button class="btn" id="ctAdd">${icon("plus")}Add contact</button></div>
      `);
    $("#ctPrev").onclick = () => this.load(this.page - 1);
    $("#ctNext").onclick = () => this.load(this.page + 1);
    $("#ctAdd").onclick = e => run(e.currentTarget, async () => {
      await API.contactAdd({ name: inputVal("ctName"), number: inputVal("ctNum") });
      $("#ctName").value = $("#ctNum").value = "";
      await this.load(this.page);
    }, "Contact added");
    $("#ctDel").onclick = e => {
      const ids = $$("#ctList tr[data-id]").filter(r => $("input", r).checked).map(r => +r.dataset.id);
      run(e.currentTarget, async () => {
        for (const id of ids.sort((x, y) => y - x)) { await API.remove("DeleteContactList", [id], this.page); await wait(300); }
        await this.load(1);
      }, `${ids.length} contact${ids.length === 1 ? "" : "s"} deleted`);
    };
    this.load(1);
  },
  async load(p) {
    $("#ctList").innerHTML = skel();
    try {
      const r = await router("ContactList", "pageIndex=" + Math.max(1, p)) || {};
      this.page = Math.max(1, r.curPage || p);
      const pages = Math.max(1, r.totalPage || 1);
      setText("ctCount", r.totalRecords ? `${r.totalRecords}` : "");
      setText("ctPage", `${this.page} of ${pages}`);
      $("#ctPrev").disabled = this.page <= 1; $("#ctNext").disabled = this.page >= pages;
      const data = r.data || [];
      $("#ctList").innerHTML = data.length
        ? `<table><thead><tr><th style="width:36px"><input type="checkbox" id="ctAll" aria-label="Select all contacts on this page"></th><th>Name</th><th>Phone number</th></tr></thead><tbody>${data.map(c => `
          <tr data-id="${esc(c.contactid)}"><td><input type="checkbox" aria-label="Select ${esc(c.smsName)}" style="accent-color:var(--ink)"></td><td>${esc(c.smsName)}</td><td class="mono">${esc(c.phoneNumber)}</td></tr>`).join("")}</tbody></table>`
        : empty("No contacts yet", "Add one below. Contacts are stored on the router.");
      const del = $("#ctDel"), all = $("#ctAll"), boxes = $$("#ctList td input[type=checkbox]");
      if (all) all.onchange = () => { boxes.forEach(b => b.checked = all.checked); sync(); };
      const sync = () => { const n = boxes.filter(b => b.checked).length; del.hidden = !n; del.lastChild.textContent = n ? `Delete ${n}` : "Delete"; if (all) { all.checked = n === boxes.length; all.indeterminate = n > 0 && n < boxes.length; } };
      boxes.forEach(b => b.onchange = sync); sync();
    } catch (e) {
      $("#ctList").innerHTML = empty("Couldn't load contacts", esc(e.message));
    }
  },
};

/* ---------- system: admin, time, firmware, power ---------- */
const ZONES = "Midway -11:00|Honolulu -10:00|Anchorage -08:00|Los Angeles -07:00|Tijuana -07:00|Phoenix -07:00|Chihuahua -06:00|Denver -06:00|Costa Rica -06:00|Chicago -05:00|Mexico City -05:00|Regina -06:00|Bogota -05:00|New York -04:00|Caracas -04:30|Barbados -04:00|Halifax -03:00|Manaus -04:00|Santiago -03:00|St Johns -02:30|Recife -03:00|Sao Paulo -03:00|Buenos Aires -03:00|Godthab -03:00|Montevideo -03:00|South Georgia -02:00|Azores +00:00|Cape Verde -01:00|Casablanca +01:00|London -04:00|Amsterdam +02:00|Belgrade +02:00|Brussels +02:00|Madrid +02:00|Sarajevo +02:00|Windhoek +02:00|Brazzaville +01:00|Amman +03:00|Athens +03:00|Istanbul +03:00|Beirut +03:00|Cairo +02:00|Helsinki +03:00|Jerusalem +03:00|Minsk +03:00|Harare +02:00|Baghdad +03:00|Moscow +03:00|Kuwait +03:00|Nairobi +03:00|Tehran +03:30|Baku +05:00|Tbilisi +04:00|Yerevan +04:00|Dubai +04:00|Kabul +04:30|Karachi +05:00|Oral +05:00|Yekaterinburg +05:00|Kolkata +05:30|Colombo +05:30|Kathmandu +05:45|Dhaka +06:00|Yangon +06:30|Krasnoyarsk +07:00|Bangkok +07:00|Jakarta +07:00|Shanghai +08:00|Hong Kong +08:00|Irkutsk +08:00|Kuala Lumpur +08:00|Perth +08:00|Taipei +08:00|Seoul +09:00|Tokyo +09:00|Yakutsk +09:30|Adelaide +10:30|Darwin +09:30|Brisbane +10:00|Hobart +11:00|Sydney +11:00|Vladivostok +10:00|Guam +10:00|Magadan +10:00|Noumea +11:00|Majuro +12:00|Auckland +13:00|Fiji +12:00|Tongatapu +13:00"
  .split("|").map((z, i) => { const k = z.lastIndexOf(" "); return [i, `${z.slice(0, k)} (GMT${z.slice(k + 1)})`]; });
const FW_CHECK = { 1: "Couldn't reach the update server. Check the internet connection.", 2: "A new version is available.", 3: "The firmware is up to date." };
const FW_DL = { 5: "Download failed. Try again later.", 6: "Downloaded. Installing now; keep the router powered on.", 7: "Charge the battery above 70% before updating.", 8: "Update installed." };

PARITY.system = {
  render() {
    $("#syAdmin").innerHTML = group("Router password", `
      ${formRow("Current password", `<input class="input" id="adOld" type="password" autocomplete="current-password">`)}
      ${formRow("New password", `<input class="input" id="adNew" type="password" autocomplete="new-password">`, "4 to 20 letters and numbers.")}
      ${formRow("Repeat new password", `<input class="input" id="adNew2" type="password" autocomplete="new-password">`)}
      <div class="row actions"><button class="btn" id="adSave">Change password</button></div>
    `, "The password you use to sign in to this page.");
    $("#adSave").onclick = e => run(e.currentTarget, async () => {
      if ($("#adNew").value !== $("#adNew2").value) throw new Error("The new passwords don't match.");
      await API.password($("#adOld").value, $("#adNew").value);
      $("#adOld").value = $("#adNew").value = $("#adNew2").value = "";
    }, "Router password changed");

    $("#syTime").innerHTML = group("Date and time", `
      ${valueRow("Router clock", "tmNow")}
      ${row("Set time zone automatically", sw("tmAuto", "Set time zone automatically"), "Uses the time zone from the mobile network.")}
      ${formRow("Time zone", select("tmZone", ZONES, R().clock?.timezone))}
    `);
    const auto = $("#tmAuto");
    auto.addEventListener("change", async () => {
      auto.dataset.busy = "1";
      await run(null, async () => { await API.autoTime(auto.checked); await poll(); }, auto.checked ? "Automatic time zone on" : "Automatic time zone off");
      delete auto.dataset.busy; update();
    });
    $("#tmZone").addEventListener("change", e => run(null, async () => { await API.zone(+e.target.value); await poll(); }, "Time zone saved"));

    $("#syFw2").innerHTML = group("Firmware", `
      ${row("Check online", `<button class="btn secondary" id="fwCheck">Check for update</button>`, `<span id="fwMsg">Version ${esc(dash().swVersion || "")}</span>`)}
      <div class="row" id="fwDlRow" hidden><div><div class="label">Install update</div><div class="help">Keep the router powered and charged above 70%. An update removes the 4G lock and this page.</div></div><div><button class="btn" id="fwDl">${icon("download")}Download and install</button></div></div>
      ${formRow("Install from file", `<input type="file" id="fwFile" accept=".zip" class="input" style="padding:5px 8px;height:auto"><button class="btn danger" id="fwUp">Install</button>`, "A .zip package for this exact model. It removes the 4G lock and this page, and the wrong file can stop the router from starting.")}
    `);
    $("#fwCheck").onclick = e => run(e.currentTarget, async () => {
      await router("checkupdates");
      setText("fwMsg", "Checking");
      const st = await API.pollState("checkupdatesback", ["1", "2", "3"], 30);
      setText("fwMsg", FW_CHECK[st] || "No answer from the update server.");
      $("#fwDlRow").hidden = st !== "2";
    });
    armed($("#fwDl"), "Confirm install", b => run(b, async () => {
      await router("downloadupdates");
      setText("fwMsg", "Downloading");
      const st = await API.pollState("downloadupdatesback", ["5", "6", "7", "8"], 300);
      setText("fwMsg", FW_DL[st] || "The download is taking long. Check again later.");
    }));
    armed($("#fwUp"), "Confirm install", b => run(b, async () => {
      const f = $("#fwFile").files[0];
      await API.firmware(f);
    }, "File sent. The router is installing it; keep it powered on."));

    $("#syPowerOff").innerHTML = `
      ${row("Turn off", `<button class="btn danger" id="syOff">${icon("power")}Turn off</button>`, "Turn the router back on with its power button.")}
      ${row("Reset to factory settings", `<button class="btn danger" id="syReset">Reset</button>`, "Erases Wi-Fi, APN and password settings. The Wi-Fi name and password go back to the ones on the label.")}`;
    armed($("#syOff"), "Confirm turn off", b => run(b, () => API.power("jsonp_power_off"), "Turning off"));
    armed($("#syReset"), "Confirm reset", b => run(b, () => API.power("jsonp_recovery_system"), "Resetting. The router restarts with factory settings."));
  },
  update() {
    const c = R().clock || {};
    setText("tmNow", c.time);
    setChecked("tmAuto", c.isAutoTimezone === "true");
    const z = $("#tmZone");
    if (z) { z.disabled = c.isAutoTimezone === "true"; if (document.activeElement !== z && c.timezone != null) z.value = c.timezone; }
  },
};
