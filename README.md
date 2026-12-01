# XTRA PR71: 4G + Panel Kit

For the **Banglalink XTRA PR71** pocket router (Unisoc UIS8310 / UMS9117).
It installs a new control panel at `http://192.168.0.1` and makes "4G only" a real lock.

![Mobile network page](screenshots/mobile-network.png)

**Download:** Code > Download ZIP, then extract it. Don't run it from inside the zip.

## Will it work on my router?

Only if the firmware is **exactly the same version**. Run `1-CHECK.bat`; it reads the router and says
COMPATIBLE or NOT COMPATIBLE. It doesn't change anything. A router that looks the same can have different firmware.

> **Don't use the "Firmware update / Browse" button on the router's page.** It expects the maker's own
> update package. These files are raw flash images and go in over USB only.

## Install (Windows, about 5 minutes)

1. Install [Python 3](https://www.python.org/downloads/) and tick **Add python.exe to PATH**.
2. Right-click `0-DRIVER (run as admin).bat` and choose **Run as administrator**.
3. Power the router on (battery in, above 50%) and plug it in by USB. Plug in **one** PR71 only.
   Wait until Device Manager > Ports shows **SPRD AT**.
4. Close every browser tab that has the router's page open.
5. Run `1-CHECK.bat`. Continue only if it says **COMPATIBLE**.
6. Run `2-INSTALL.bat` and type `YES`. Don't unplug until it says **DONE**.
7. After a minute open `http://192.168.0.1`, press **Ctrl+F5** and sign in with the router's usual password.
8. On **Overview**, choose **4G only**. On **Wi-Fi**, set a strong password.

Each run saves that router's own firmware in `backups`. Keep it.

## Go back to the original

Run `3-RESTORE.bat`, or write that router's own copy from `backups` back.

## If something goes wrong

| You see | Do this |
|---|---|
| No router found | Replug USB, use another port or cable, check step 2 |
| Did not accept / USB connection failed | Nothing is written before the word **Writing**. Unplug USB, take the battery out for 15 s, start again |
| NOT COMPATIBLE | Stop. Use prompt 2 in `PROMPTS.md` |
| Web page stuck | Restart the router, or run `python pr71.py reboot` |

**If it was cut off** (USB lost after "Writing"): unplug USB, battery out 15 s, battery in, power on, plug in USB,
run the same file again and type `SAME`. If Windows shows no router at all, it needs the service-mode pads on the
board or a repair shop; that case has not been tried.

## What the panel can't do

- USSD doesn't work over 4G. The panel moves to 2G for about a minute and comes back by itself.
- In "3G and 2G" mode the router can't say which of the two it is using.
- With "4G only" and no 4G signal there is no internet.
- The router accepts commands from anyone on its Wi-Fi, without a login. Use a strong Wi-Fi password.
- A factory reset should erase settings only (not tested). An official update likely removes the panel and the lock.

## Tested / not tested

Tested on one router: the flash method, the panel, the 4G lock over restarts, USSD, inbox, Wi-Fi and block settings
surviving a restart, APN, data limit. **Not tested:** `pr71.py` on a second router (it was tested in simulation
only; the method is the same as the one used on the first router), factory reset, DHCP and password change,
eSIM, SMS delivery, operators other than Grameenphone.

## Never share or copy between routers

`nv.bin` (IMEI and radio calibration), `boot0.bin`, `boot1.bin`. They are not in this kit on purpose.
Use this on routers you own or may modify. It can void the warranty, and a failed flash can stop a router from starting.

## Folders

| | |
|---|---|
| `firmware` | Stock and modified images (`webres` = web page, `user` = 4G lock) |
| `tools`, `driver` | USB loaders and the Unisoc USB driver |
| `source` | Panel source. `python build.py` makes `source/dist/webres_panel.bin` |
| `docs/TECHNICAL.md` | Addresses, offsets and firmware quirks |
| `PROMPTS.md` | What to ask an AI assistant |
