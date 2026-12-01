/* ===================================================================== messages
   Firmware facts this page is built around:
   - reading the inbox while the radio switches mode, a USSD code runs, or just after boot hangs the web server
   - asking for a page past the last one never answers
   - a message's id is its position, so it changes whenever a text arrives or is deleted
   - the delete call takes a short list only, so messages are deleted one at a time, last first */
const PER_PAGE = 6;
let radioHold = 0;                                      // no inbox reads before this time
const holdRadio = secs => { radioHold = Math.max(radioHold, now() + secs); };
function smsWait() {
  const up = /(\d+):(\d+):(\d+)$/.exec(dash().functionTimes || "");
  const boot = up && +up[1] === 0 && +up[2] === 0 ? 60 - +up[3] : 0;
  return Math.ceil(Math.max(0, boot, radioHold - now(), ussdRun ? 45 : 0));
}
const smsKey = m => `${m.smsDate}|${m.phoneNumber}|${m.smsContent}`;
const smsWho = m => (m.phoneNumber || "").trim() || "Operator";
const smsDay = d => String(d || "").replace(/\s+/g, " ").replace(/:\d\d$/, "").trim();

PAGES.messages = {
  title: "Messages",
  items: null, picked: new Set(), shown: 30, query: "", busy: false,
  render(el) {
    el.innerHTML = head("Messages", "Texts received on the router's SIM.") +
      `<section class="group">
        <div class="history-head"><h2>Inbox <span class="faint tnum" id="smCount"></span></h2>
          <button class="btn ghost" id="smReload">${icon("refresh")}Refresh</button></div>
        <div class="rows">
          <div class="bulk" id="smBulk" hidden>
            <label class="pick"><input type="checkbox" id="smAll"><span id="smPicked">Select all</span></label>
            <input class="input" id="smFind" type="search" placeholder="Search" aria-label="Search messages">
            <button class="btn danger" id="smDel" hidden>Delete</button>
          </div>
          <div id="smList">${skel()}</div>
        </div>
      </section>
      <dialog class="sheet" id="smView" aria-labelledby="smvWho">
        <div class="sheet-head"><div><b id="smvWho"></b><time id="smvTime"></time></div><button class="btn ghost icon" id="smvClose" aria-label="Close">${icon("close")}</button></div>
        <div class="sheet-body" id="smvText"></div>
        <div class="sheet-foot">
          <button class="btn ghost icon" id="smvPrev" aria-label="Newer message">${icon("left")}</button>
          <button class="btn ghost icon" id="smvNext" aria-label="Older message">${icon("right")}</button>
          <span style="flex:1"></span>
          <button class="btn danger" id="smvDel">Delete</button>
          <button class="btn secondary" id="smvCopy">Copy</button>
          <button class="btn" id="smvReply">Reply</button>
        </div>
      </dialog>` +
      group("New message", `
        ${formRow("To", `<input class="input" id="smTo" inputmode="tel" autocomplete="off" placeholder="Phone number">`)}
        ${formRow("Message", `<textarea class="input" id="smText" rows="4" maxlength="670"></textarea><span class="faint tnum" id="smLen">0 characters</span>`)}
        <div class="row actions"><button class="btn" id="smSend">${icon("send")}Send</button></div>
      `);
    $("#smReload").onclick = () => this.load();
    $("#smFind").oninput = e => { this.query = e.target.value.trim().toLowerCase(); this.paint(); };
    $("#smAll").onchange = e => { for (const m of this.visible()) e.target.checked ? this.picked.add(m.k) : this.picked.delete(m.k); this.paint(); };
    armed($("#smDel"), "Confirm delete", () => this.remove([...this.picked]));
    $("#smList").addEventListener("change", e => {
      const k = e.target.closest(".msg")?.dataset.k; if (k == null) return;
      const m = this.items[+k]; e.target.checked ? this.picked.add(m.k) : this.picked.delete(m.k); this.bulk();
      e.target.closest(".msg").classList.toggle("sel", e.target.checked);
    });
    $("#smList").addEventListener("click", e => {
      if (e.target.closest("#smMore")) { this.shown += 30; return this.paint(); }
      const b = e.target.closest(".msg-open"); if (b) this.open(+b.closest(".msg").dataset.k);
    });
    const v = $("#smView");
    $("#smvClose").onclick = () => v.close();
    v.addEventListener("click", e => { if (e.target === v) v.close(); });
    $("#smvPrev").onclick = () => this.step(-1);
    $("#smvNext").onclick = () => this.step(1);
    v.addEventListener("keydown", e => { if (e.key === "ArrowLeft") this.step(-1); if (e.key === "ArrowRight") this.step(1); });
    $("#smvCopy").onclick = () => this.copy(this.cur.smsContent);
    $("#smvReply").onclick = () => { $("#smTo").value = smsWho(this.cur); v.close(); $("#smText").focus(); $("#smText").scrollIntoView({ block: "center" }); };
    armed($("#smvDel"), "Confirm delete", () => { v.close(); return this.remove([this.cur.k]); });
    $("#smText").oninput = e => setText("smLen", `${e.target.value.length} characters`);
    $("#smSend").onclick = e => run(e.currentTarget, async () => {
      const number = $("#smTo").value.trim(), text = $("#smText").value;
      must(/^\+?\d{2,20}$/.test(number), "Enter a phone number using digits, optionally starting with +.");
      must(text.trim(), "Write a message first.");
      const sure = await API.sms(number, text);
      $("#smText").value = ""; setText("smLen", "0 characters");
      return sure;
    }, sure => sure ? "Message sent" : "Message handed over. This router can't confirm delivery, so check before sending it again.");
    this.load();
  },
  enter() { this.load(true); },
  update() {
    const w = smsWait();
    if (this.waiting) { if (w) this.hold(w); else this.load(); return; }
    if (this.items && !w && !this.busy && Date.now() - this.at > 60000 && !this.picked.size && !$("#smView").open && !$("#smFind").value) this.load(true);
  },
  hold(w) {
    this.waiting = true;
    $("#smReload").disabled = true;
    if (!this.items) { $("#smBulk").hidden = true; $("#smList").innerHTML = empty("Inbox opens shortly", `The router is settling on the network. About ${w} s.`); }
  },
  async page(n) {
    must(!smsWait(), "The router is switching networks. Try again in a minute.");
    return await router("PageList", "pageIndex=" + n, 30000) || {};
  },
  async fetchAll() {
    const first = await this.page(1), list = [...(first.data || [])], pages = Math.min(first.totalPage || 1, 40);
    for (let p = 2; p <= pages; p++) list.push(...((await this.page(p)).data || []));
    const seen = {};                                    // identical texts still get distinct keys
    return list.map((m, i) => { const k = smsKey(m); seen[k] = (seen[k] || 0) + 1; return { ...m, i, k: `${k}|${seen[k]}` }; });
  },
  async load(quiet) {
    if (this.busy) return;
    const w = smsWait();
    if (w) return this.hold(w);
    this.waiting = false; this.busy = true; this.at = Date.now();
    $("#smReload").disabled = true;
    if (!quiet || !this.items) { if (!this.items) $("#smList").innerHTML = skel(); }
    try {
      this.items = await this.fetchAll();
      const keys = new Set(this.items.map(m => m.k));
      for (const k of this.picked) if (!keys.has(k)) this.picked.delete(k);
      this.paint();
    } catch (e) {
      if (!this.items) $("#smList").innerHTML = empty("Couldn't load messages", esc(e.message)); else if (!quiet) toast(e.message, true);
    } finally { this.busy = false; $("#smReload").disabled = false; }
  },
  visible() { return (this.items || []).filter(m => !this.query || `${smsWho(m)} ${m.smsContent}`.toLowerCase().includes(this.query)); },
  paint() {
    const list = this.visible(), all = this.items || [];
    setText("smCount", all.length ? String(all.length) : " ");
    $("#smBulk").hidden = !all.length;
    $("#smList").innerHTML = list.length
      ? list.slice(0, this.shown).map(m => `
        <article class="msg${this.picked.has(m.k) ? " sel" : ""}" data-k="${m.i}">
          <input type="checkbox" aria-label="Select message from ${esc(smsWho(m))}"${this.picked.has(m.k) ? " checked" : ""}>
          <button class="msg-open"><span class="msg-head"><span class="who">${esc(smsWho(m))}</span><time>${esc(smsDay(m.smsDate))}</time></span><span class="body clip">${esc(m.smsContent)}</span></button>
        </article>`).join("") + (list.length > this.shown ? `<div class="row actions"><button class="btn secondary" id="smMore">Show more</button></div>` : "")
      : all.length ? empty("No matches") : empty("No messages", "Texts sent to this SIM appear here.");
    this.bulk();
  },
  bulk() {
    const vis = this.visible(), n = this.picked.size, on = vis.filter(m => this.picked.has(m.k)).length;
    $("#smAll").checked = !!vis.length && on === vis.length;
    $("#smAll").indeterminate = on > 0 && on < vis.length;
    setText("smPicked", n ? `${n} selected` : "Select all");
    const d = $("#smDel");
    d.hidden = !n;
    if (!d.classList.contains("armed")) d.textContent = n ? `Delete ${n}` : "Delete";
  },
  open(i) {
    const m = this.items[i]; if (!m) return;
    this.cur = m;
    setText("smvWho", smsWho(m)); setText("smvTime", smsDay(m.smsDate));
    $("#smvText").textContent = m.smsContent || "";
    $("#smvReply").hidden = !/^\+?\d{2,20}$/.test(smsWho(m));
    const vis = this.visible(), at = vis.indexOf(m);
    $("#smvPrev").disabled = at <= 0; $("#smvNext").disabled = at < 0 || at >= vis.length - 1;
    if (!$("#smView").open) $("#smView").showModal();
  },
  step(d) { const vis = this.visible(), m = vis[vis.indexOf(this.cur) + d]; if (m) this.open(m.i); },
  copy(text) {                                          // the clipboard API needs https, this page is http
    const t = document.createElement("textarea");
    t.value = text; $("#smView").append(t); t.select();
    const ok = document.execCommand("copy"); t.remove();
    toast(ok ? "Copied" : "Couldn't copy. Select the text instead.", !ok);
  },
  async remove(keys) {
    if (this.busy || !keys.length) return;
    this.busy = true;
    const btn = $("#smDel"); let done = 0;
    for (const x of [btn, $("#smReload"), $("#smAll")]) x.disabled = true;
    try {
      let list = await this.fetchAll();
      const want = new Set(keys);
      for (;;) {
        const m = list.findLast(x => want.has(x.k));    // last first, so earlier positions don't move
        if (!m) break;
        btn.textContent = `Deleting ${done + 1} of ${keys.length}`;
        // re-read the page it is on right before deleting: positions shift when a text arrives
        const pg = await this.page(Math.floor(m.i / PER_PAGE) + 1), now_ = (pg.data || [])[m.i % PER_PAGE];
        if (!now_ || smsKey(now_) !== smsKey(m) || pg.totalRecords !== list.length) { list = await this.fetchAll(); if (!list.some(x => want.has(x.k))) break; continue; }
        must(Number(now_.messageid) === m.i, "The router numbers these messages differently, so nothing more was deleted.");
        await router("DeleteList", param("deleList", [{ id: m.i, curpage: 1 }]), 30000);
        let gone = false;
        for (let t = 0; t < 6 && !gone; t++) { await wait(600); gone = Number((await this.page(1)).totalRecords) === list.length - 1; }
        must(gone, "The router did not delete that message.");
        want.delete(m.k); this.picked.delete(m.k); list.splice(m.i, 1); done++;
      }
      toast(`${done} message${done === 1 ? "" : "s"} deleted`);
    } catch (e) { toast(done ? `${done} deleted, then stopped: ${e.message}` : e.message, true); }
    finally {
      this.busy = false;
      for (const x of [btn, $("#smReload"), $("#smAll")]) x.disabled = false;
      await this.load(true);
    }
  },
};
