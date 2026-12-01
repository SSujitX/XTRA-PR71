# XTRA PR71: 4G + Panel Kit

For the **Banglalink XTRA PR71** pocket router (Unisoc UIS8310 / UMS9117).
It installs a new control panel at `http://192.168.0.1` and makes "4G only" a real lock.

![Mobile network page](screenshots/mobile-network.png)

## What you get

| | Stock | With this kit |
|---|---|---|
| Network choice | 4G/3G/2G, 3G/2G, 2G | **4G only**, 3G and 2G, 2G only |
| Falls back to 2G/3G | Yes, and the page can still say 4G | No. 4G or nothing |
| Page at 192.168.0.1 | Operator's page | Own panel: 9 pages, dark mode, phone layout, no PC needed |
| USSD | Fails on 4G | Steps to 2G, answers menus, returns to 4G |
| Messages | Basic | Full text, search, reply, bulk delete |
| Operator | Profile name | Detected from the SIM (Grameenphone, Robi, Cirkle/Airtel, Banglalink, Teletalk) |
| Signal, SINR, history | Partial | Shown, with "No service" when there is none |

It **can't** add 5G (the chip is 4G), VoLTE, a stronger signal, or unlock a SIM-locked router.

**Download:** [latest release](https://github.com/SSujitX/XTRA-PR71/releases/latest). Extract the whole zip first.
Don't run anything from inside the zip.

## Will it work on my router?

The first router shows, on its System page: model **MIFI_8310_m1c**, software **1.00ME**, hardware **A3**. Build:
`uis8310_csm18-06m_stoneoim_jc22 ... halo-stable_user_20221110174140`.

| Your router | What to do |
|---|---|
| PR71, check says COMPATIBLE | Install. Same files, so it should behave the same |
| PR71, check says NOT COMPATIBLE | Don't force it. Port it: prompt 2 in [PROMPTS.md](PROMPTS.md) and [HOW-IT-WAS-DONE](docs/HOW-IT-WAS-DONE.md) |
| Other Unisoc UIS8310/UMS9117 router | Only the method may apply. Never flash these images |
| Any other chip | Doesn't apply |

Only if the firmware is **exactly the same version**. `1-CHECK.bat` reads the router and says COMPATIBLE or
NOT COMPATIBLE. It writes nothing, but the router restarts, so its Wi-Fi is off for about a minute.

> **Don't use the "Firmware update / Browse" button on the router's page.** It expects the maker's own
> update package. These files are raw flash images and go in over USB only.

## Install (64-bit Windows on Intel/AMD)

1. Install [Python 3](https://www.python.org/downloads/) and tick **Add python.exe to PATH**.
2. Right-click `0-DRIVER (run as admin).bat` > **Run as administrator**.
3. Leave the **battery in** and above 50%. Hold the power button 3 to 5 seconds until the lights come on, wait about
   60 seconds, then plug in a USB **data** cable. Connect one PR71 only.
4. Open Device Manager > Ports and look for **SPRD AT**.
5. Close every browser tab with the router's page. Stop the PC from going to sleep.
6. Run `1-CHECK.bat`. Continue only if it says **COMPATIBLE**. Wait a minute for the router to come back.
7. Run `2-INSTALL.bat` and type `YES`. About 3 minutes. **Don't unplug USB or touch the battery** until it says **DONE**.
8. Wait a minute, open `http://192.168.0.1`, press **Ctrl+F5** and sign in with the router's usual password.
9. On **Overview** choose **4G only**. On **Wi-Fi** set a strong password.
10. Wait a minute and run `5-VERIFY.bat` with USB connected. **SAME AS THE FIRST ROUTER** means the panel files, the
    chosen mode and the modem's 4G lock all match. It only reads.

During steps 6 and 7 the lights, Wi-Fi and SPRD AT disappear and "SPRD U2S Diag" shows up. That is normal.
Each run saves that router's firmware in `backups`. Keep it.

## Battery reset (when the router is stuck)

Service mode survives unplugging USB, because the battery keeps it on.

1. Unplug USB.
2. Take the battery out and **wait 15 seconds**.
3. Put the battery back.
4. Hold the power button 3 to 5 seconds until the lights come on.
5. Wait 60 seconds, then plug USB in.

This fixed the first router every time it got stuck. **Never do it while the window says "Writing".**

## If something goes wrong

| You see | Do this |
|---|---|
| No router found | Check steps 2 to 4, then try another cable or USB port |
| More than one router | Unplug the others |
| Can't open COM port | Close other programs that use it, replug USB |
| Service-mode connection failed | Nothing was written in that run. Battery reset, run the same file again |
| NOT COMPATIBLE | Stop. Use prompt 2 in [PROMPTS.md](PROMPTS.md) |
| STOPPED after "Writing" | Battery reset, run the same file again, type `SAME` |
| A working version is back | The write failed but the router is safe. Change cable/port and try again |
| Web page stuck, USB works | `4-RESTART.bat` |
| Old page still shows | Ctrl+F5, or a private window |
| No router in Windows after a cut-off write | Battery reset twice, then another USB port. If it still doesn't show, it needs the service pads on the board or a repair shop. **That case has not been tried** |

## Go back to the original

Run `3-RESTORE.bat` and type `YES`. Your settings stay as they are.

## What the panel can't do

- USSD doesn't work over 4G. The panel moves to 2G for about a minute and comes back by itself.
- In "3G and 2G" mode the router can't say which of the two it is using.
- With "4G only" and no 4G signal there is no internet.
- The router accepts commands from anyone on its Wi-Fi, without a login. Use a strong Wi-Fi password.
- A factory reset should erase settings only (not tested). An official update likely removes the panel and the lock.

## Tested / not tested

**On one real router:** the flash method, the panel, 4G lock over restarts, USSD, inbox, Wi-Fi and block settings
over a restart, APN, data limit.

**In simulation only:** `pr71.py` (26 checks, including cut-off, failed write, failed repair and wrong firmware).
Its USB traffic was compared byte for byte with the tool that flashed the real router, and is identical.

**Not tested:** the kit on a second router, the driver file on another PC, factory reset, DHCP and admin password
change, eSIM, SMS delivery, operators other than Grameenphone.

## Never share or copy between routers

`nv.bin` (IMEI and radio calibration), `boot0.bin`, `boot1.bin`. They are not in this kit on purpose.
Use this only on routers you own or may modify. It can void the warranty, and a failed flash can stop a router
from starting.

## Folders

| | |
|---|---|
| [PROMPTS.md](PROMPTS.md) | What to ask Claude, Cursor or ChatGPT |
| [docs/HOW-IT-WAS-DONE.md](docs/HOW-IT-WAS-DONE.md) | The full story, including what failed |
| [docs/TECHNICAL.md](docs/TECHNICAL.md) | Addresses, offsets and firmware quirks |
| `AGENTS.md`, `CLAUDE.md` | Safety rules that Cursor, Codex and Claude Code read by themselves |
| `firmware` | Stock and modified images (`webres` = web page, `user` = 4G lock) |
| `tools`, `driver` | USB loaders, launcher and the Unisoc USB driver |
| `source` | Panel source. `python build.py` makes `source/dist/webres_panel.bin` |
