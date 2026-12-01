/* ===================================================================== router API
   Same endpoints and parameter quirks as the stock page. The router's web server is small,
   so requests go out one at a time. */
let lane = Promise.resolve();
function router(path, query = "", timeout = 10000) {
  const job = async () => {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), timeout);
    try {
      const r = await fetch(`/${path}?callback=cb${query ? "&" + query : ""}&_=${Date.now()}`, { signal: ctl.signal, cache: "no-store" });
      if (!r.ok) throw new Error(`The router answered with error ${r.status}.`);
      return parseReply(await r.text());
    } catch (e) {
      if (e.name === "AbortError" || e instanceof TypeError) throw new Error("The router didn't answer. Check that you're still connected to it.");
      throw e;
    } finally { clearTimeout(t); }
  };
  const p = lane.then(job, job);
  lane = p.catch(() => {});
  return p;
}
function parseReply(body) {
  body = body.trim();
  if (!body) return null;
  const a = body.indexOf("("), b = body.lastIndexOf(")");
  const inner = a >= 0 && b > a ? body.slice(a + 1, b).trim() : body;
  const json = s => { try { return JSON.parse(s); } catch { return JSON.parse(s.replace(/[\u0000-\u001f]/g, " ")); } };
  if (inner[0] === '"') return parseXml(json(inner));
  if (inner[0] === "{" || inner[0] === "[") return json(inner);
  return inner;
}
function parseXml(text) {
  const doc = new DOMParser().parseFromString(text.trim(), "text/xml");
  if (doc.querySelector("parsererror")) {
    const o = {};
    for (const m of text.matchAll(/<(\w+)>([^<]*)<\/\1>/g)) o[m[1]] = m[2];
    return o;
  }
  const conv = el => {
    const kids = [...el.children];
    if (!kids.length) return (el.textContent || "").trim();
    if (kids.every(k => k.tagName === "Item")) return kids.map(conv);
    return Object.fromEntries(kids.map(k => [k.tagName, conv(k)]));
  };
  const v = conv(doc.documentElement);
  return typeof v === "string" ? {} : v;
}
const param = (name, obj) => name + "=" + encodeURIComponent(typeof obj === "string" ? obj : JSON.stringify(obj));
const okState = r => !!r && typeof r === "object" && String(r.state) === "1";
const must = (ok, msg) => { if (!ok) throw new Error(msg); };
const accepted = r => { must(okState(r), "The router did not accept the change."); return r; };
const wait = ms => new Promise(r => setTimeout(r, ms));

const API = {
  async login(user, pass) {
    const e = encodeURIComponent;                       // the stock page encodes twice
    return okState(await router("adminLogin", param("loginparam", { username: e(user), password: e(pass) })));
  },
  async network(b) {
    holdRadio(45);
    const cur = await router("jsonp_internetconn") || {};
    const mode = Number(b.mode ?? cur.netType ?? 2);
    must([0, 1, 2].includes(mode), "Unknown network mode.");
    const roaming = Number(Boolean(b.roaming ?? cur.isRoaming === "true"));
    const data = Number(Boolean(b.data ?? cur.isDataOpen === "true"));
    accepted(await router("postnetwork", param("postnetwork", `{type:${mode},roaming:${roaming},isdataopen:${data}}`), 20000));
  },
  async wifi(b) {
    const w = await router("jsonp_uapxb_wlan_security_settings") || {};
    const check = (name, v, lo, hi) => {
      must(v.length >= lo && v.length <= hi, `${name} must be ${lo} to ${hi} characters.`);
      must(!/[ "']/.test(v) && [...v].every(c => c.codePointAt(0) >= 1 && c.codePointAt(0) <= 254), `${name} can't contain spaces, quotes or special symbols.`);
    };
    const ssid = b.ssid.trim(), pwd = b.password.trim();
    check("Network name", ssid, 1, 32); check("Password", pwd, 8, 60);
    must(b.maxcount >= 1 && b.maxcount <= 10, "Maximum devices must be between 1 and 10.");
    accepted(await router("changeWifi", param("wifiparam", {
      username: ssid, password: pwd, maxcount: String(b.maxcount), iswifihot: String(w.iswifihot ?? "1"),
      wifitype: 4, bandtype: 0,                         // the stock page always sends these
      isHide: b.hidden ? 1 : 0,
      isClose: w.isClose === "true" ? 0 : 1,            // inverse of the value read, as the stock page does
    }), 20000));
  },
  async apn(b) {
    const cur = await router("jsonp_pin_apn_setting") || {};
    must(cur.m__ip !== "false", "No SIM card in the router.");
    const val = (k, rk = k) => String((b[k] ?? cur[rk]) || "None").slice(0, 31);
    const proto = p => ({ IPV4: "IPV4", IPV6: "IPV6", IPV4V6: "IPV4/IPV6", "IPV4/IPV6": "IPV4/IPV6" })[p] || "IPV4";
    const auth = String(b.mApnauthtype ?? cur.mApnauthtype ?? "0");
    must(["0", "1", "2", "3"].includes(auth), "Unknown authentication type.");
    const apn = {
      mApnname: val("mApnname"), mApnapn: val("mApnapn"), mApnproxy: val("mApnproxy"), mApnport: val("mApnport"),
      mApnuser: val("mApnuser"), mApnpassword: val("mApnpassword"), mApnserver: val("mApnserver"), mApnmmsc: val("mApnmmsc"),
      mApnmmsproxy: val("mApnmmsproxy"), mApnmmsport: val("mApnmmsport"), mApnmcc: val("mApnmcc"), Apnmnc: val("mApnmnc"),
      mApnauthtype: auth, mApntype: val("mApntype"),
      mApnrp: proto(b.protocol ?? cur.mApnp),           // the write call puts the protocol in mApnrp
      apnroamtype: proto(b.roamProtocol ?? cur.mApnrp), Apnmvnotype: val("Apnmvnotype"),
    };
    must(apn.mApnapn !== "None", "Enter the APN.");
    accepted(await router("postApnList", param("apnList", apn), 20000));
  },
  async dataLimit(b) {
    const amount = parseFloat(b.amount) || 0;
    must(!b.enabled || amount > 0, "Enter a data allowance greater than zero.");
    const unit = b.unit === "GB" ? 1024 ** 3 : 1024 ** 2;
    accepted(await router("datausage", param("datausageparam", { dataLimit: b.enabled, settingData: b.enabled ? Math.trunc(amount * unit) : 0 })));
  },
  async dhcp(b) {
    const [x, y, s, e] = [b.third, b.router, b.start, b.end].map(v => /^\d{1,3}$/.test(v) ? +v : -1);
    must(x >= 0 && x <= 255, "The third number must be 0 to 255.");
    must(y >= 1 && y <= 254, "The router address must end in 1 to 254.");
    must(s >= 2 && s <= 254 && e >= 2 && e <= 254, "The address range must end in 2 to 254.");
    must(s < e, "The range must start below where it ends.");
    must(!(s <= y && y <= e), "The router's own address can't be inside the range.");
    const p = { ipaddress: `192.168.${x}.${y}`, ipstart: `192.168.${x}.${s}`, ipend: `192.168.${x}.${e}` };
    accepted(await router("dhcpdata", param("dhcp", p), 20000));
    return { newAddress: p.ipaddress };
  },
  async macFilter(b) {
    let macs = b.macs.map(m => m.trim().toLowerCase()).filter(Boolean);
    must(macs.length <= 10, "At most 10 addresses.");
    for (const m of macs) must(/^([0-9a-f]{2}:){5}[0-9a-f]{2}$/.test(m) && m !== "00:00:00:00:00:00" && !(parseInt(m.slice(0, 2), 16) & 1), `${m} is not a valid device MAC address.`);
    must(new Set(macs).size === macs.length, "The same address is listed twice.");
    must(!b.status || macs.length, "Add at least one address to block.");
    if (!b.status) macs = [];
    const slots = Array.from({ length: 10 }, (_, i) => ({ id: i, mac: macs[i] || "" }));
    await router("wirelessmacfilters", param("macfiltersparm", [...slots, { macstatus: b.status }]), 20000);
  },
  async contactAdd(b) {
    must(/^\+?\d{1,32}$/.test(b.number), "Enter a phone number using digits, optionally starting with +.");
    must(b.name && !b.name.includes(" ") && b.name.length <= 20, "Name is required, up to 20 characters, without spaces.");
    await router("AddContactList", param("MessageList", { pnumber: b.number, content: b.name }));
  },
  async remove(endpoint, ids, page) {
    must(ids.length, "Select at least one item.");
    await router(endpoint, param("deleList", ids.map(id => ({ id, curpage: page }))), 20000);
  },
  async password(old, next) {
    for (const v of [old, next]) must(/^[0-9A-Za-z]{4,20}$/.test(v), "Passwords use 4 to 20 letters and numbers only.");
    must(okState(await router("modifyUser", param("modifyparam", { olapsd: old, newpsd: next }))), "The current password is wrong.");
  },
  async zone(z) { accepted(await router("selecttimezone", param("timezone", { mySelect: String(z) }))); },
  async autoTime(on) {                                  // the endpoint only toggles
    const c = await router("jsonp_usbstatus1") || {};
    if ((c.isAutoTimezone === "true") !== on) await router("jsonp_auto_time_zone");
  },
  esim: on => router("postesim", param("postesim", { esim: on ? 1 : 0 }), 20000),
  async simPin(pin) {
    must(/^\d{4,8}$/.test(pin), "The PIN is 4 to 8 digits.");
    must(okState(await router("operator", param("operatorparam", { pinnumber: pin }))), "The SIM did not accept that PIN.");
  },
  async sms(number, text) {
    accepted(await router("PostMessageList", param("MessageList", { pnumber: number, content: text }), 20000));
    for (let i = 0; i < 15; i++) {                      // 1 = sent, 0 = not sent yet
      await wait(2500);
      if (String((await router("messageback").catch(() => null))?.state ?? "") === "1") return true;
    }
    return false;                                       // it usually went out; the router just never says so
  },
  /* One USSD request. The router answers state 2 while an earlier request is still open;
     that clears by itself in about a minute, so keep asking. */
  async ussd(code, { live = () => true, onBusy = () => {}, replyMs = 30000, busyMs = 80000 } = {}) {
    const t0 = Date.now();
    for (;;) {
      if (!live()) return null;
      const st = String((await router("ussd", param("ussdparam", { ussdnumber: code }), 20000))?.state ?? "");
      if (st === "1") break;
      if (Date.now() - t0 > busyMs) return null;
      onBusy();
      await wait(4000);
    }
    const t1 = Date.now();
    while (live() && Date.now() - t1 < replyMs) {
      await wait(1500);
      const r = (await router("ussdback").catch(() => null))?.state;
      if (r) return String(r);
    }
    return null;
  },
  async pollState(endpoint, done, tries) {
    for (let i = 0; i < tries; i++) {
      await wait(2000);
      const r = await router(endpoint).catch(() => null);
      const st = String((r && typeof r === "object" ? r.state : r) ?? "");
      if (done.includes(st)) return st;
    }
    return null;
  },
  async firmware(f) {
    must(f, "Choose a .zip firmware file first.");
    must(/\.zip$/i.test(f.name) && f.size > 1024 && f.size < 20 * 1024 * 1024, "Choose a .zip file between 1 KB and 20 MB.");
    const r = await fetch("/upload/file", { method: "POST", headers: { "Content-Type": "application/octet-stream", uploadfile_name: encodeURIComponent(f.name) }, body: f });
    must(r.ok, "The router rejected the file.");
  },
  /* The router often drops the connection while it goes down, so no answer is normal here. */
  power: endpoint => router(endpoint, "", 8000).catch(() => null),
};
