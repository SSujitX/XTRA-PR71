# How it was done

Everything learned on the first router, including what went wrong. If `1-CHECK.bat` says COMPATIBLE you don't need
this: use the kit. This page is for understanding it, or for porting it to another firmware.

## 1. Dead ends (don't repeat them)

| Tried | Result |
|---|---|
| A hidden "4G only" in the web page | None. The page only sends 0 (2G), 1 (3G/2G), 2 (4G/3G/2G) |
| Sending mode 3, 4, 5 or 6 to the web API | It answers OK and keeps 2 |
| SSH, Telnet, ADB | Ports closed |
| `AT+SPTESTMODEM` with mode 3 over USB | Works for about 25 s, then the router's own software sets automatic again |
| `AT+SPREBOOT`, `SPDLOAD`, `SPUSBMODE`, `SADB`, `CUSBADB` | Rejected |
| PC helper "Stay on 4G" that restarts the radio | Only pulls it back after a drop, needs a PC, cuts the internet for 20 s |
| Web "Firmware update / Browse" | A block-level update pack with CRC32. Never tried: no sample pack to copy, and a bad one can brick it |
| Zadig, libusb, `spd_dump.exe` | Not needed. The normal serial driver owns the port, so a serial tool was written |
| Boot cable, test pads, opening the case | Not needed |

## 2. Wrong conclusions, corrected

| First said | Truth |
|---|---|
| ASR/Marvell chip | Unisoc UIS8310 / UMS9117, MOCOR RTOS. The page only reuses an old Marvell template |
| The router stays on 4G | It was often on 2G while its page said 4G. Ask the modem, not the page |
| Service mode needs hardware | `AT+AUTODLOADER` on the SPRD AT port enters it in about 2 s |
| Web files are in `user`, then in a FAT disk, then compressed and impossible | Plain text in the `sres0001` pack at 0x90000004 |
| The panel is too big to fit | The whole panel fits when it replaces three stock files of the same size |
| Restyling the stock page is enough | It looked bad. The page was replaced |
| USSD is broken | It can't work on 4G (no VoLTE), and one stuck code blocks the next |
| Sending SMS fails | The SIM's quota showed 13 of 13 test messages used. Delivery unconfirmed |
| A test on the live Wi-Fi is harmless | It renamed and hid the network, and devices lost it. Warn first |

## 3. What worked, step by step

1. **Driver.** Unisoc serial driver 4.21.39.134. Windows shows *SPRD AT* and *SPRD DIAG* (USB 1782:000C).
2. **Reference firmware.** The D-Link DWR-910M update has the same platform (`uis8310_128MB_M2_halo_rel`) with symbols.
   It gave the function names and the USB loaders `fdl1.bin` and `fdl2.bin`. Nothing else from it is flashed.
3. **Service mode.** `AT+AUTODLOADER` > USB 1782:4D00 (*SPRD U2S Diag*) > FDL1 at 0x6200 > FDL2 at 0x80100000.
4. **Full backup.** Read boot0 0x80000001, boot1 0x80000002, kernel 0x80000003, user 0x80000004, nv 0x90000001, web
   0x90000004. 1 KB reads stalled and dropped the router; **8 KB reads** are fast and stable. `nv`, `boot0` and `boot1`
   stay private and are never written.
5. **Write test on an unused partition**, read back, compared. Only then the real ones.
6. **4G lock.** Find the function, change one byte, write `user`, read all 9 MB back, restart:

   ```
   MMIMIFI_setNetworkType, file offset 0x5617D2 of user.bin
   F8 B5 07 46 9D 48 06 24 0D 46 14 30      occurs exactly once
                     ^^ 0x5617D8: movs r4,#6 (automatic) -> 03 (LTE only)
   ```
   `9D 48` is a relative load and differs between builds, so on another firmware confirm by disassembly.
   There is no checksum to fix: the image header's hash field is zero, and the changed image boots.
7. **Panel.** Three slots in `webres` are overwritten in place and padded with newlines. Every byte outside them stays
   the same, so the pack's index is untouched. `source/build.py` does this and checks it.
8. **Check.** Files served by the router compared with the build, 36 page loads (desktop, tablet, phone, dark), modem
   asked for its mode, restart, asked again.

## 4. The battery part

Service mode got stuck several times. Cause: the **port was opened a second time after FDL2 was loaded**, or a read
stopped halfway. The router then ignored software, had no Wi-Fi, and stayed like that after unplugging USB, because the
battery kept it powered. What fixed it every time:

1. Unplug USB
2. Battery out, wait 15 seconds
3. Battery in
4. Hold power 3 to 5 seconds until the lights come on
5. Wait 60 seconds, plug USB in

Nothing was damaged. The lasting fix: backup, write, read-back and restart in **one session**, which `pr71.py` does.
For flashing the battery stays **in**, so a loose cable can't cut the power during a write.

USB also dropped once while FDL was loading. Nothing had been written and the router restarted by itself.
After a flash the page didn't answer for about a minute. That was only the restart: wait before judging.

## 5. Bugs found in the panel, and the fix

| Bug | Fix in the panel |
|---|---|
| USSD never answered | Go to 2G, wait for the network, dial, return to 4G |
| "Busy" (state 2) after a stuck code | Wait and retry for about a minute |
| The next code was taken as a menu answer | Menus are shown as menus, with a reply box and an end button |
| Tab closed in the middle left the router on 2G | A note in the browser; opening the page again returns to 4G |
| Inbox read during a switch or just after boot hung the web server | The page waits ("Inbox opens shortly") |
| Reading past the last inbox page never answers | Page number is limited |
| Deleting several messages removed wrong ones or overflowed | One at a time, last first, re-checked |
| "4G, Connected" with no service | Empty band, or -55 dBm at level 1 or lower, means No service |
| "3G" shown while on 2G | Shown as 3G/2G, since the router can't tell |
| SINR blank | Blank means 0 dB |
| Wi-Fi save could turn Wi-Fi off | `isClose` is inverted: 1 keeps it on |
| Two operator names | One name everywhere, from the SIM's MCC/MNC |
| Old page after flashing | Versioned file names, and Ctrl+F5 once |
| An ad blocker on the PC injected scripts into the page | Expected; `5-VERIFY` allows for it |

## 6. Bugs found in the installer, and the fix

| Bug | Fix |
|---|---|
| A half-written router could be restarted | A journal file; it is never restarted until repaired |
| A failed repair could put the broken copy back | Falls back to the stock image |
| Two routers: it picked one | Refuses |
| Loader files not checked | SHA-256 checked |
| Driver script didn't notice missing admin rights | Checks and says so |

## 7. Still unknown

Second router, factory reset, admin password and DHCP change, eSIM, SIM PIN, power off from the panel, SMS delivery,
deleting with more than 6 messages, real SIMs of other operators, and recovery when Windows can't see the router at all.
If you test one, please open an issue with the result. Leave out IMEI, ICCID, phone numbers and passwords.
