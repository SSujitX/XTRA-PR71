# How it was done

What worked on the first router, in order, and what didn't.

| Step | What happened |
|---|---|
| 1. Web settings | No "4G only" option. The page said 4G even while the modem was on 2G |
| 2. AT command | `AT+SPTESTMODEM` accepted 4G only, but the router's own software put it back to auto after about 25 s |
| 3. "Stay on 4G" on a PC | A helper that restarted the radio. It only pulled the router back after it had dropped, so it wasn't a lock |
| 4. Service mode | `AT+AUTODLOADER` on the SPRD AT port, with the normal USB driver. No shorting of pads was needed |
| 5. Backup | Read the flash with FDL1/FDL2. Small 1 KB reads stalled; **8 KB reads** worked |
| 6. Write test | Erase, write and read back on an **unused** partition first |
| 7. 4G lock | One byte in `user` (06 -> 03), written and read back in full. After restart the modem reported 3 (LTE only) |
| 8. Web page | First thought impossible. The pages are plain text in `webres`, so each was replaced by one of the same size |
| 9. Panel | Built, checked on the router, then fixed for USSD, inbox, operator detection and no-service display |

## The battery part

Service mode was left stuck several times. The cause each time was **opening the port a second time after FDL2 was
loaded**, or a read that stopped halfway. The router then ignored software, showed no Wi-Fi, and stayed like that after
unplugging USB, because the battery kept it powered.

What fixed it every time:

1. Unplug USB
2. Battery out, wait 15 seconds
3. Battery in
4. Hold power 3 to 5 seconds until the lights come on
5. Wait 60 seconds, plug USB in

Nothing was damaged. The lasting fix was software: backup, write, read-back and restart now happen in **one session**.

The battery stays **in** for flashing, so a loose USB cable can't cut the power in the middle of a write.
No boot key, no shorting and no Zadig/libusb driver is needed.

## Mistakes worth knowing

- Reading the inbox during a network switch or right after boot hung the web server. So did stress tests.
- A Wi-Fi test renamed and hid the real network for a few minutes and devices lost it. Warn before such tests.
- "SMS failed" from the router was wrong: the SIM's quota showed the messages were used. Delivery is unconfirmed.
- A screenshot almost went public with the SIM serial in it. Check screenshots by eye.
