# Technical notes

## Platform
Unisoc UIS8310 / UMS9117, MOCOR RTOS, STONEOIM web server. No signature check was seen on these partitions
(modified images boot). USB 1782:000C normal (SPRD AT + DIAG + RNDIS), 1782:4D00 service mode.

## Service mode
`AT+AUTODLOADER` on the SPRD AT port reboots into the boot ROM. Load FDL1 to 0x6200 (CRC16 framing), FDL2 to
0x80100000 (checksum framing). Do everything in one session: reopening the port after FDL2 is loaded wedges the
router until the battery is pulled (steps in README, "Battery reset"; unplugging USB alone doesn't help). If USB drops while loading, the router reboots unharmed.

| Block | Content | Size |
|---|---|---|
| 0x80000004 | user (application) | 0x900000 |
| 0x90000004 | webres (`sres0001` resource pack) | 0x300000 |
| 0x90000001 | nv: IMEI and calibration. **Never write** | |

## 4G lock
One byte in user.bin: file offset **0x5617D8, 06 -> 03** (offset is for this firmware only). It is the default in
`MMIMIFI_setNetworkType` (`movs r4,#6` auto becomes `#3` LTE only). Web mode 2 becomes LTE only; mode 1 sends 0xE,
mode 0 sends 0xA. Check with `AT+SPTESTMODEM?` (first number 3).

## Web files
Plain, uncompressed, no checksum. Replace with the same size (pad with newlines).

| URL | Offset in webres | Size | Holds |
|---|---|---|---|
| `/` and `/main.html` | 0x1E7ECC | 15091 | shell |
| `/css/styles_mini.css` | 0x130348 | 91448 | styles + embedded Inter subset |
| `/js/rel/jquery.min.js` | 0x146880 | 95957 | the whole app |

The server sends `max-age=3600`, so CSS/JS links carry a version and a new install needs Ctrl+F5.

## Web API quirks
- JSONP GET, no login needed. The sign-in page only guards the panel.
- `ussd`: state 1 accepted, 2 busy (clears in about a minute). A code sent on 4G hangs and blocks later ones.
  An open operator menu takes the next code as its answer.
- `PageList` (inbox): 6 per page; a page past the end never answers; `messageid` is a position, so it moves.
  Reading it during a mode switch, USSD or early boot can hang the web server.
- `DeleteList`: ignores the page, 128-byte buffer. Delete one at a time, last first.
- `messageback` 0 means "not confirmed", not "failed". `AT+CMGS` says "SIM failure", yet 13 test sends left the
  SIM's quota exactly 13 lower. Delivery is unconfirmed.
- No service: the label and IP stay old. Tells: empty `dashBand` in mode 2, or -55 dBm at level <= 1.
- `dashSinr` empty means 0 dB. `strengthDbm` is RSRP (matches the modem within about 1 dB).
- In mode 1 the label says 3G even when the modem is on 2G.
- `changeWifi`: `isClose` is sent inverted (1 = Wi-Fi stays on), `wifitype` 4 and `bandtype` 0 always.
- No IMS/VoLTE (`+CIREG: 0,0,0`).
- The operator is taken from the APN's MCC/MNC plus the network name. Cirkle is the former Airtel (470-07).
