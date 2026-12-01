/* ===================================================================== USSD
   USSD needs the operator's 2G/3G side unless VoLTE is on, and this router has no VoLTE. A code sent on
   4G only never gets an answer and blocks the next ones, so the page steps to 2G for the code and back. */
const OPS = {
  gp: ["Grameenphone", [["Balance", "*566#"], ["Internet balance", "*121*1*4#"], ["My number", "*2#"], ["Main menu", "*121#"]]],
  robi: ["Robi", [["Balance", "*222#"], ["Internet balance", "*3#"], ["My number", "*140*2*4#"], ["Internet packs", "*4#"]]],
  airtel: ["Cirkle", [["Balance", "*778#"], ["Internet balance", "*3#"], ["My number", "*2#"], ["Internet packs", "*4#"]]],
  bl: ["Banglalink", [["Balance", "*124#"], ["Internet balance", "*5000*500#"], ["My number", "*511#"], ["Internet packs", "*5000#"]]],
  tt: ["Teletalk", [["Balance and internet", "*152#"], ["My number", "*551#"], ["Packs", "*111#"]]],
};
/* The borrowed mode is written down with a heartbeat. If the tab closes mid-code, the next page
   that opens puts the router back on 4G only. */
const BACK = "pr71.back";
let ussdRun = null;
async function restoreMode() {
  const b = LS.get(BACK, null);
  if (!b || ussdRun || now() - b.t < 20) return;
  try { await API.network({ mode: 2 }); LS.set(BACK, null); } catch { /* next poll tries again */ }
}

PAGES.ussd = {
  title: "USSD",
  once: ["apn"],
  render(el) {
    el.innerHTML = head("USSD", "Check your balance, see your number or buy a pack.") +
      group("Dial a code", `
        <div class="row form" id="usOpRow"><div><div class="label">Operator</div></div><div class="ctl"><span class="value" id="usOpName"></span></div></div>
        <div class="row form" id="usPickRow" hidden><div><div class="label">Operator</div><div class="help">Not recognized from this SIM.</div></div><div class="ctl">${select("usOp", [["", "Choose"], ...Object.entries(OPS).map(([k, v]) => [k, v[0]])], "")}</div></div>
        <div class="row form" id="usChipRow"><div><div class="label">Shortcuts</div></div><div class="ctl"><div class="chips" id="usChips"></div></div></div>
        ${formRow("Code", `<input class="input" id="usCode" placeholder="*121#" autocomplete="off" inputmode="tel" style="max-width:220px" aria-label="USSD code"><button class="btn" id="usDial">Send</button>`)}
        <div class="row note" id="usNote" hidden>This router can't send USSD over 4G. A code moves it to 2G for a minute or two, then back to 4G only. Internet stops in between.</div>
      `) +
      group("Reply", `
        <div class="reply" id="usReply" aria-live="polite"><span class="faint">The operator's reply appears here.</span></div>
        <div class="row form" id="usAnsRow" hidden><div><div class="label">Answer the menu</div></div><div class="ctl"><input class="input short" id="usAns" inputmode="tel" autocomplete="off" maxlength="20" aria-label="Answer"><button class="btn secondary" id="usAnsBtn">Send answer</button></div></div>
        <div class="row" id="usBackRow" hidden><div><div class="label" id="usBackT"></div><div class="help">The router goes back by itself when you're done.</div></div><div><button class="btn secondary" id="usBack">Return to 4G now</button></div></div>
      `);
    $("#usOp").onchange = () => this.update();
    $("#usDial").onclick = () => this.dial($("#usCode").value.trim());
    $("#usCode").onkeydown = e => { if (e.key === "Enter") this.dial(e.target.value.trim()); };
    $("#usAnsBtn").onclick = () => this.dial($("#usAns").value.trim(), true);
    $("#usAns").onkeydown = e => { if (e.key === "Enter") this.dial(e.target.value.trim(), true); };
    $("#usBack").onclick = () => this.goBack();
  },
  chips(op) {
    if ($("#usChips").dataset.op === (op || "")) return;
    $("#usChips").dataset.op = op || "";
    $("#usChipRow").hidden = !op;
    $("#usChips").innerHTML = (op ? OPS[op][1] : []).map(([n, c]) => `<button class="btn secondary" data-code="${c}">${n} <span class="faint">${c}</span></button>`).join("");
    $$("#usChips button").forEach(b => { b.disabled = !!ussdRun?.busy; b.onclick = () => this.dial(b.dataset.code); });
  },
  update() {
    // the network label changes while the radio switches, so the operator is only re-read between codes
    if (!ussdRun) {
      const op = simOperator();
      $("#usOpRow").hidden = !op; $("#usPickRow").hidden = !!op;
      setText("usOpName", op ? OPS[op][0] : "");
      this.chips(op || $("#usOp").value || null);
    }
    $("#usNote").hidden = String(net().netType) !== "2" || !!ussdRun;
  },
  say(text, faint = true) { $("#usReply").innerHTML = faint ? `<span class="faint">${esc(text)}</span>` : esc(text); },
  lock(on) {
    if (ussdRun) ussdRun.busy = on;
    $$("#usChips button").forEach(b => b.disabled = on);
    $("#usAnsBtn").disabled = $("#usDial").disabled = on;
    if (on) $("#usDial").setAttribute("aria-busy", "true"); else $("#usDial").removeAttribute("aria-busy");
  },
  async service(live, secs) {                           // wait until the radio has service on the new mode
    const t0 = Date.now();
    await wait(8000);
    while (live() && Date.now() - t0 < secs * 1000) {
      const d = await router("jsonp_dashboard").catch(() => null);
      if (d && /[23]G\s*$/.test(d.networkType || "") && dbmOf(d) != null && !searching(d)) { await wait(4000); return true; }
      await wait(2500);
    }
    return false;
  },
  async dial(code, answer = false) {
    if (ussdRun?.busy || ussdRun?.leaving) return;
    if (!(answer ? /^[0-9*#+]{1,20}$/ : /^[*#][0-9*#+]{1,38}$/).test(code)) return toast(answer ? "Enter the number of a menu option." : "Enter a USSD code like *121#.", true);
    if (!answer) { $("#usCode").value = code; $("#usAnsRow").hidden = true; }
    $("#usAns").value = "";
    ussdRun ||= { back: String(net().netType) === "2", stop: false, mode: null };
    const mine = ussdRun, live = () => !mine.stop;
    clearInterval(mine.count);
    if (mine.back) { LS.set(BACK, { t: now() }); mine.beat ||= setInterval(() => LS.set(BACK, { t: now() }), 5000); }
    this.lock(true);
    $("#usBackRow").hidden = !mine.back;
    setText("usBackT", "Away from 4G only");
    this.update();
    let reply = null;
    const once = async opt => API.ussd(code, { live, onBusy: () => this.say("An earlier request is still open. Waiting for it to clear, up to a minute."), ...opt });
    try {
      // 2G answers most reliably here; 3G is the second choice
      for (const mode of mine.back && mine.mode == null ? [0, 1] : [null]) {
        if (!live()) break;
        if (mode != null) {
          this.say(`Moving to ${mode === 0 ? "2G" : "3G"} to send ${code}`);
          await API.network({ mode });
          if (!await this.service(live, 75)) continue;
        }
        for (let i = 0; i < (answer ? 1 : 2) && live() && !reply; i++) {
          this.say(i ? `No reply yet, sending ${code} again` : `Waiting for the reply to ${code}`);
          reply = await once({ replyMs: answer ? 40000 : 30000 });
          // an open menu takes a new code as its answer and then closes, so send the code once more
          if (reply && !answer && /wrong input|invalid/i.test(reply) && live()) {
            await wait(3000);
            reply = await once({}) || reply;
          }
        }
        if (reply) { mine.mode = mode ?? mine.mode; break; }
      }
    } catch (e) { toast(e.message, true); }
    if (mine.stop) return;
    this.lock(false);
    if (reply) {
      this.say(reply, false);
      $("#usAnsRow").hidden = false;
      if (!mine.back) return this.finish();
      let left = 45;
      const tick = () => { if (document.activeElement === $("#usAns") && $("#usAns").value) left = Math.max(left, 20); setText("usBackT", `Returning to 4G only in ${left} s`); if (left-- <= 0) this.goBack(); };
      tick(); mine.count = setInterval(tick, 1000);
    } else {
      this.say(`No reply to ${code}. The signal may be too weak for USSD here. Move the router near a window and try again.`);
      if (mine.back) await this.goBack(); else this.finish();
    }
  },
  finish() {
    if (ussdRun) { clearInterval(ussdRun.count); clearInterval(ussdRun.beat); }
    ussdRun = null;
    this.update();
  },
  async goBack() {
    const mine = ussdRun;
    if (!mine || mine.leaving) return;
    mine.leaving = mine.stop = true;
    clearInterval(mine.count);
    setText("usBackT", "Returning to 4G only");
    $("#usBack").disabled = true;
    $("#usAnsRow").hidden = true;
    if (mine.busy) this.say("Stopped.");
    let ok = false;
    for (let i = 0; i < 4 && !ok; i++) {
      try { await API.network({ mode: 2 }); ok = true; } catch { await wait(3000); }
    }
    this.lock(false);
    this.finish();
    if (ok) LS.set(BACK, null);                         // otherwise restoreMode keeps trying
    $("#usBack").disabled = false;
    $("#usBackRow").hidden = true;
    toast(ok ? "Back on 4G only. Internet returns in a moment." : "Couldn't return to 4G only yet. Still trying.", !ok);
    poll();
  },
};
