# Prompts

| Assistant | How to use it |
|---|---|
| **Claude Code** | Open a terminal in this folder, run `claude`, paste a prompt. It reads `CLAUDE.md` by itself |
| **Cursor** | File > Open Folder, choose this folder, **Agent** mode, paste a prompt. It reads `AGENTS.md` by itself |
| **ChatGPT (chat)** | It can't touch your PC. Use prompt 6 and paste the text from the windows back |
| **Codex** | Like Claude Code: open this folder, paste a prompt. It reads `AGENTS.md` by itself |

An assistant can't unplug USB or take the battery out. When it asks, do it, then type `connected, check`.
Before prompts 1, 3 and 5, do steps 1 to 4 of the README.

## 1. Install on another PR71 (Claude Code, Cursor, Codex)

```
Read AGENTS.md, README.md and docs/TECHNICAL.md in this folder first. I own this router and it is connected by USB.
Goal: install the panel and the 4G lock.
1. Run "python -m pip install pyserial", then "python pr71.py check". Show me the output.
2. If it fails, tell me the exact physical steps (battery reset in README) and wait until I say "connected, check".
3. Only if it says COMPATIBLE: wait until SPRD AT is back, ask me for a clear YES, then run
   "echo YES | python pr71.py install". If it ever asks for SAME, I run 2-INSTALL.bat myself.
   Run it in one go, in the foreground, with at least 10 minutes of time. Never stop it, run two at once, or open the COM port from another tool meanwhile.
4. After DONE wait 60 seconds. I choose "4G only" on Overview. Then run "python pr71.py verify" and show me the output.
   It must say SAME AS THE FIRST ROUTER. Explain any FAIL or SKIP line.
5. Finish with a list: done and verified / done but not verified / not done.
If anything is NOT COMPATIBLE or a check fails, stop and tell me. Don't work around it.
```

## 2. Port it to a different firmware version

```
Read AGENTS.md, README.md, docs/TECHNICAL.md and docs/HOW-IT-WAS-DONE.md first. "pr71.py check" said NOT COMPATIBLE.
This router's own firmware is in the newest folder in backups/. Work on files only; don't write to the router yet.
1. Compare it with firmware/webres_original.bin and user_original.bin and report what differs.
2. webres: save the stock /, /css/styles_mini.css and /js/rel/jquery.min.js from the router, find each one's exact
   offset and size in the dump, and check that each occurs exactly once. Same-size replacement only.
3. user: find the function that matches MMIMIFI_setNetworkType (see TECHNICAL.md), show me its disassembly,
   and only then propose the one-byte change. Don't assume the old offset.
4. Compare the router's web API with source/src/api.js and list differences.
5. Make a separate kit folder with new images and SHA-256 values. Test pr71.py there against an emulated router:
   install, restore, wrong firmware, failed write, cut-off write and repair.
Show me the evidence for every offset and wait for my OK before flashing. Flash webres and user in separate,
single sessions, each with a full read-back.
```

## 3. Change the panel

```
Read AGENTS.md and docs/TECHNICAL.md. I want this change in the panel: <describe it>.
Edit source/src, run source/build.py, preview with source/dev.py (it blocks settings changes) and show me
screenshots on desktop, phone and dark mode. Plain, honest interface: no gradients, no filler text, colour only
for network type. Don't read the inbox during a network switch, USSD or the first minute after boot.
After I approve: copy dist/webres_panel.bin to firmware/, update its SHA in pr71.py, keep the old image as an
accepted state so an upgrade isn't refused, then install.
```

## 4. Something is broken

```
Read AGENTS.md, README.md and docs/TECHNICAL.md. Problem: <what you did, what you expected, what happened, screenshot>.
Diagnose read-only first: the web API, then AT commands on the SPRD AT port (COPS, CEREG, CSQ, SPTESTMODEM).
Tell me the cause with evidence and what you have NOT checked. Ask before changing settings, restarting,
resetting, sending SMS or flashing. Warn me before anything that drops the Wi-Fi. Don't stress-test the router.
```

## 5. Put the original back

```
Read AGENTS.md and README.md. Run "python pr71.py check". If it says COMPATIBLE, ask me for a clear YES, run
"echo YES | python pr71.py restore" in one go, wait 60 seconds and check that the stock page is back.
```

## 6. ChatGPT, or any chat that can't run commands

Attach `README.md` and `docs/TECHNICAL.md`, then paste:

```
I own a Banglalink XTRA PR71 router and I'm following the attached README on Windows. You can't run anything on my
PC, so guide me one step at a time and wait for my answer after each step.
Rules:
- Use only the bat files in the kit. Don't invent commands, flash addresses, files or other flashing tools.
- After each bat file, ask me to paste the whole window text, and tell me what it means before the next step.
- Only let me run 2-INSTALL.bat after 1-CHECK.bat said COMPATIBLE. Finish with 5-VERIFY.bat.
- If it stops, use the README's table and "Battery reset" steps. Never tell me to remove the battery or USB while
  the window says "Writing".
- Never suggest the router page's firmware upload, a factory reset, or files from another router (nv, boot0, boot1).
- If you're not sure, say so and stop.
Start by asking which Windows version I have and whether Device Manager > Ports shows "SPRD AT".
```

## 7. Router stuck or cut off

```
Read AGENTS.md and README.md ("Battery reset" and "If something goes wrong"). My router is stuck.
Last text in the window: <paste it>. What I see now: <lights, Wi-Fi, Device Manager ports>.
First tell me whether a write had started (look for backups/UNFINISHED.txt) and which case in the table this is.
Then give me only the physical steps and wait for "connected, check". Don't send reset or reload the loaders into
a router that is already in service mode; do a battery reset instead. If a write was cut off, rerun the same
command and I type SAME myself, only for that same router.
```
