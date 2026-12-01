# Rules for AI assistants working in this folder

This kit flashes a real router over USB. A wrong write can stop it from starting.

## Never
- Write or copy `nv`, `boot0` or `boot1` (IMEI, calibration, bootloaders), or ask for another router's copy.
- Weaken or skip the SHA-256, read-back or journal checks in `pr71.py`.
- Use the router's web firmware upload, or any other flashing tool.
- Interrupt, time out, background or run twice a `pr71.py` command, or open the COM port meanwhile.
- Commit anything from `backups/`, or publish IMEI, ICCID, phone numbers, Wi-Fi names or passwords.
- Factory-reset, send SMS, or change Wi-Fi settings unless the user asked for exactly that.

## Always
- `python pr71.py check` first. Continue only on COMPATIBLE. Ask for a clear YES before install or restore.
- Every command restarts the router. Say so beforehand: its Wi-Fi is off for about a minute.
- One service-mode session per power-on. If it fails, use the battery reset in `README.md`: unplug USB, battery out
  15 s, battery in, hold power 3 to 5 s, wait 60 s, plug USB in. The user does this; wait for their word.
- After "Writing", never advise unplugging or removing the battery until it says DONE or STOPPED.
- `backups/UNFINISHED.txt` means a write was cut off. Same router: rerun the command, the user types SAME.
- Report what was verified, what was not, and any failure as it is.

## Live router
- Read-only first. No load tests: the web server hangs easily.
- Don't read the inbox during a network switch, USSD or the first minute after boot, and never past its last page.
- Build: `python source/build.py`. Preview: `python source/dev.py` (blocks writes by default).
