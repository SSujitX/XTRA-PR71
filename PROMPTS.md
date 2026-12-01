# Prompts

Open this folder in Claude Code (or a similar assistant that can run commands), plug the router in by USB,
and paste one prompt.

## 1. Install on another PR71

```
Read README.md and docs/TECHNICAL.md in this folder first. I own this router and it is connected by USB.
Goal: install the panel and the 4G lock.
1. Run "python pr71.py check" and show me the result.
2. Only if it says COMPATIBLE, ask me once, then run "python pr71.py install".
3. After it restarts, check that http://192.168.0.1 serves the new page, that "4G only" is selected,
   and that AT+SPTESTMODEM? on the SPRD AT port starts with 3 while that mode is on.
Rules: never write nv, boot0 or boot1. Don't change the checks in pr71.py. Don't use the web firmware upload.
If anything is NOT COMPATIBLE or a check fails, stop and tell me.
```

## 2. Port it to a different firmware version

```
Read README.md and docs/TECHNICAL.md first. "pr71.py check" said NOT COMPATIBLE. This router's own firmware
is in the newest folder in backups/. Work on the files only; don't write to the router yet.
1. Compare it with firmware/webres_original.bin and user_original.bin and report what differs.
2. webres: fetch the stock /, /css/styles_mini.css and /js/rel/jquery.min.js from the router, find each one's
   exact offset and size in the dump, and check that each occurs exactly once. Same-size replacement only.
3. user: find the function that matches MMIMIFI_setNetworkType (see TECHNICAL.md), show me its disassembly,
   and only then propose the one-byte change. Don't assume the old offset.
4. Compare the router's web API with source/src/api.js and list differences.
5. Make a separate kit folder with new images and SHA-256 values, and repeat the simulation tests.
Show me the evidence for every offset and wait for my OK before flashing anything.
```

## 3. Change the panel

```
Read docs/TECHNICAL.md. I want this change in the panel: <describe it>.
Edit source/src, run source/build.py, preview with source/dev.py (it blocks settings changes) and show me
screenshots on desktop, phone and dark mode. Plain, honest interface: no gradients, no filler text, colour only
for network type. Don't read the inbox during a network switch, USSD or the first minute after boot.
After I approve: copy dist/webres_panel.bin to firmware/, update its SHA in pr71.py, keep the old image as an
accepted state so an upgrade isn't refused, then install.
```

## 4. Something is broken

```
Read README.md and docs/TECHNICAL.md. Problem: <what you did, what you expected, what happened, screenshot>.
Diagnose read-only first: the web API, then AT commands on the SPRD AT port (COPS, CEREG, CSQ, SPTESTMODEM).
Tell me the cause with evidence and what you have NOT checked. Ask before changing settings, restarting,
resetting, sending SMS or flashing. Don't stress-test the router.
```

## 5. Put the original back

```
Read README.md. Run "python pr71.py check". If it says COMPATIBLE, run "python pr71.py restore" after I confirm,
then check that the stock page is back.
```
