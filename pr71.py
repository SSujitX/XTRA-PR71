"""PR71 4G + Panel kit. Windows, Python 3.9+, pyserial.

  python pr71.py check      read the router's firmware, back it up, say if it is compatible (writes nothing)
  python pr71.py install    the same, then install the panel and the 4G lock
  python pr71.py restore    put the stock firmware back
  python pr71.py reboot     restart a router whose web page is stuck
  python pr71.py verify     after installing: does it work like the first router? (read-only, no restart)

Nothing is erased unless the router's own firmware is byte-for-byte the version this kit was made for.
Every run saves a backup first, every write is read back and compared, and a failed write is rolled back.
"""
import hashlib, json, re, struct, sys, time
from pathlib import Path

ROOT = Path(__file__).resolve().parent
FW, TOOLS = ROOT / "firmware", ROOT / "tools"
PARTS = {  # name: (flash block, size, stock file, modified file)
    "webres": (0x90000004, 0x300000, "webres_original.bin", "webres_panel.bin"),
    "user": (0x80000004, 0x900000, "user_original.bin", "user_4glock.bin"),
}
SHA = {
    "webres_original.bin": "7498ac6e62c9a7d9f697543be747eaaf6b2e96162a19579268796c5336ceb0e9",
    "webres_panel.bin": "fc46d359641e2af6113ca1d0f58c5e0179c391b907286be49b167946a10e2b0d",
    "user_original.bin": "eba75421594eddcd191f9604263ce92de3b2eaf7a48ee06a04b6a829b81b2d04",
    "user_4glock.bin": "be2b3aa6589d24e00696915226c3d640f226dde50807c003bad776658a05683f",
    "fdl1.bin": "5c08d9456f2372e03025bc395e82cd37658db1a98de44afb9d43968819389ac5",
    "fdl2.bin": "f363848d6b623c8e30338b300e64d00c2b286f65d308a931f2cabe4024a8b99d",
}
WEB = {  # URL: (offset in webres, size)
    "/": (0x1E7ECC, 15091), "/css/styles_mini.css": (0x130348, 91448), "/js/rel/jquery.min.js": (0x146880, 95957),
}
HDR, ESC = 0x7E, 0x7D
CONNECT, START, MIDST, END, EXEC, RESET, READ, ERASE, KEEP = 0, 1, 2, 3, 4, 5, 6, 0x0A, 0x13
ACK, VER, READ_REPLY = 0x80, 0x81, 0x93
POWER_CYCLE = """Power-cycle the router, then run the same file again:
  1. Unplug the USB cable.
  2. Take the battery out and wait 15 seconds.
  3. Put the battery back.
  4. Hold the power button 3 to 5 seconds until the lights come on.
  5. Wait about 60 seconds, then plug USB in again.
Unplugging USB alone is not enough: the battery keeps it in service mode."""
sha = lambda b: hashlib.sha256(b).hexdigest()


class Stop(Exception):
    """A problem to show to the user without a traceback."""


# ------------------------------------------------------------------ Spreadtrum download protocol
def crc16(d):
    c = 0
    for b in d:
        c ^= b << 8
        for _ in range(8):
            c = ((c << 1) ^ ((0 - (c >> 15)) & 0x11021)) & 0xFFFF
    return c


def checksum(d):
    c = sum(struct.unpack("<%dH" % (len(d) // 2), d[: len(d) & ~1]))
    if len(d) & 1:
        c += d[-1]
    c = (c >> 16) + (c & 0xFFFF)
    c += c >> 16
    c = ~c & 0xFFFF
    if len(d) & 1 == 0:
        c = ((c >> 8) | ((c & 0xFF) << 8)) & 0xFFFF
    return c


class Link:
    def __init__(self, port):
        import serial
        self.sp = serial.Serial(port, 115200, timeout=0.3, write_timeout=5)
        self.sp.dtr = self.sp.rts = True
        self.crc = True
        # True while this router may be half written: it is then never restarted
        self.hold = journal().is_file()

    def send(self, typ, data=b""):
        body = struct.pack(">HH", typ, len(data)) + data
        body += struct.pack(">H", crc16(body) if self.crc else checksum(body))
        out = bytearray([HDR])
        for a in body:
            if a in (HDR, ESC):
                out.append(ESC)
                a ^= 0x20
            out.append(a)
        self.sp.write(bytes(out) + bytes([HDR]))
        self.sp.flush()

    def recv(self, timeout=15):
        buf, started, end = bytearray(), False, time.time() + timeout
        while time.time() < end:
            for v in self.sp.read(self.sp.in_waiting or 1):
                if v == HDR:
                    if started and len(buf) >= 4:
                        return self._parse(buf)
                    started = True
                elif started:
                    buf.append(v)
        return None, None

    @staticmethod
    def _parse(buf):
        out, i = bytearray(), 0
        while i < len(buf):
            if buf[i] == ESC and i + 1 < len(buf):
                out.append(buf[i + 1] ^ 0x20)
                i += 2
            else:
                out.append(buf[i])
                i += 1
        if len(out) < 6:
            return None, None
        typ, n = struct.unpack(">HH", out[:4])
        return typ, bytes(out[4 : 4 + n])

    def cmd(self, typ, data=b"", name=""):
        self.send(typ, data)
        got, _ = self.recv()
        if got != ACK:
            raise Stop(f"The router did not accept {name} (answer: {got}).")

    def upload(self, blob, addr, step):
        self.cmd(START, struct.pack(">II", addr, len(blob)), "START")
        for i in range(0, len(blob), step):
            self.cmd(MIDST, blob[i : i + step], "DATA")
        self.cmd(END, b"", "END")

    def sync(self, n, tries):
        for _ in range(tries):
            self.sp.reset_input_buffer()
            self.sp.write(bytes([HDR]) * n)
            self.sp.flush()
            if self.recv(1.2)[0] in (VER, ACK):
                return

    def load(self):
        self.crc = True
        self.sync(4, 12)
        self.cmd(CONNECT, name="CONNECT")
        self.upload((TOOLS / "fdl1.bin").read_bytes(), 0x6200, 528)
        self.cmd(EXEC, name="EXEC")
        self.crc = False
        self.sync(4, 10)
        self.cmd(CONNECT, name="CONNECT")
        self.cmd(KEEP, name="KEEP_CHARGE")
        self.upload((TOOLS / "fdl2.bin").read_bytes(), 0x80100000, 528)
        self.cmd(EXEC, name="EXEC")

    def read(self, addr, size, step=0x2000):
        out = bytearray()
        while len(out) < size:
            n = min(step, size - len(out))
            self.send(READ, struct.pack(">III", addr, n, len(out)))
            typ, d = self.recv()
            if typ != READ_REPLY or len(d or b"") != n:
                raise Stop(f"Reading the flash stopped at {len(out)} of {size} bytes.")
            out += d
        return bytes(out)

    def write(self, addr, blob):
        self.cmd(ERASE, struct.pack(">II", addr, len(blob)), "ERASE")
        self.upload(blob, addr, 0x2000)

    def reset(self):
        try:
            self.send(RESET)
            self.recv(2)
        except Exception:
            pass


# ------------------------------------------------------------------ connecting
def ports():
    import serial.tools.list_ports as lp
    at, dl = [], []
    for p in lp.comports():
        if p.vid == 0x1782 and p.pid == 0x4D00:
            dl.append(p.device)
        elif "SPRD AT" in (p.description or ""):
            at.append(p.device)
    if len(at) > 1 or len(dl) > 1:
        raise Stop("More than one router (or Unisoc device) is connected. Leave only one plugged in.")
    return (at or [None])[0], (dl or [None])[0]


def connect():
    import serial
    at, dl = ports()
    if at and dl:
        raise Stop("More than one router (or Unisoc device) is connected. Leave only one plugged in.")
    if not at and not dl:
        raise Stop("No router found. Power it on, plug it in by USB, install the driver (README step 2) and try again.")
    if not dl:
        print("Router found on", at, "- switching it to service mode")
        try:
            with serial.Serial(at, 115200, timeout=1, write_timeout=3) as s:
                s.dtr = s.rts = True
                s.write(b"AT+AUTODLOADER\r")
                time.sleep(0.5)
        except serial.SerialException as e:
            raise Stop(f"Can't open {at}: {e}. Close other programs that use it, replug USB and try again.")
        end = time.time() + 40
        while not dl and time.time() < end:
            time.sleep(0.2)
            dl = ports()[1]
        if not dl:
            raise Stop("The router did not enter service mode. Nothing was changed.\n" + POWER_CYCLE)
    time.sleep(1.5)
    try:
        link = Link(dl)
        link.load()
    except Exception as e:
        raise Stop(f"The service-mode connection failed ({e}). Nothing was written in this run.\n" + POWER_CYCLE)
    print("Connected")
    return link


# ------------------------------------------------------------------ work
def kit_files():
    for name, want in SHA.items():
        p = (TOOLS if name.startswith("fdl") else FW) / name
        if not p.is_file():
            raise Stop(f"Missing file: {p}")
        if sha(p.read_bytes()) != want:
            raise Stop(f"{p.name} is damaged. Copy the kit again.")


def classify(part, blob):
    _, _, stock, mod = PARTS[part]
    return {SHA[stock]: "stock", SHA[mod]: "modified"}.get(sha(blob), "unknown")


def backup(link):
    folder = ROOT / "backups" / time.strftime("%Y%m%d-%H%M%S")
    folder.mkdir(parents=True)
    cur, info = {}, {}
    for part, (addr, size, *_rest) in PARTS.items():
        print(f"Reading {part} ({size // 1024 // 1024} MB)")
        cur[part] = link.read(addr, size)
        (folder / f"{part}.bin").write_bytes(cur[part])
        info[part] = {"sha256": sha(cur[part]), "state": classify(part, cur[part])}
        print(f"  {info[part]['state']}")
    (folder / "info.json").write_text(json.dumps(info, indent=1))
    print("Backup saved in", folder)
    return cur, {p: i["state"] for p, i in info.items()}


# Present only while a write is unfinished. It lets the next run repair a router whose write was cut off.
def journal():
    return ROOT / "backups" / "UNFINISHED.txt"


def put(link, part, new, old):
    """Write one partition and verify it; on failure put the old content back."""
    addr = PARTS[part][0]
    journal().write_text(part)
    link.hold = True
    for attempt in range(1, 4):
        print(f"Writing {part}, attempt {attempt}. DON'T UNPLUG")
        link.write(addr, new)
        if link.read(addr, len(new)) == new:
            print("  verified")
            journal().unlink(missing_ok=True)
            link.hold = False
            return
        print("  read-back differs")
    print("Putting a working version back")
    link.write(addr, old)
    if link.read(addr, len(old)) == old:
        journal().unlink(missing_ok=True)
        link.hold = False
        raise Stop(f"{part} could not be written. A working version is back.")
    raise Stop(f"{part} could not be written OR rolled back. It stays in service mode.\n{POWER_CYCLE}\nType SAME when asked.")


def change(link, want):
    cur, state = backup(link)
    bad = [p for p, s in state.items() if s == "unknown"]
    cut_off = bool(bad) and journal().is_file() and bad == [journal().read_text().strip()]
    link.hold = cut_off
    if cut_off and want:
        print(f"An earlier write of {bad[0]} on a router was cut off.")
        if input("If THIS is that same router, type SAME to repair it: ").strip().upper() == "SAME":
            # if the repair fails, fall back to stock, never to the half-written copy
            cur[bad[0]] = (FW / PARTS[bad[0]][2]).read_bytes()
            bad = []
    if bad and cut_off:
        raise Stop(f"{bad[0]} does not match. A write was cut off earlier, so this may be a half-written router.\n"
                   "To repair it, run 2-INSTALL or 3-RESTORE again and type SAME. A different router only needs this:\n"
                   + POWER_CYCLE)
    if bad:
        raise Stop("NOT COMPATIBLE: " + ", ".join(bad) + " is a different firmware version. Nothing was changed.\n"
                   "Use the 'port to another firmware' prompt in PROMPTS.md with the backup folder above.")
    if want is None:
        print("\nCOMPATIBLE. State:", state)
        print("Nothing was written. The router restarts now; its Wi-Fi is back in about a minute.")
        return
    for part, (_a, size, stock, mod) in PARTS.items():
        new = (FW / (stock if want == "stock" else mod)).read_bytes()
        assert len(new) == size == len(cur[part])
        if state[part] == want:
            print(part, "is already", want)
        else:
            put(link, part, new, cur[part])
    print("\nDONE. The router restarts now. Open http://192.168.0.1 in a minute and press Ctrl+F5.")


def web_get(path):
    import urllib.request
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    req = urllib.request.Request("http://192.168.0.1" + path, headers={"Cache-Control": "no-cache"})
    return opener.open(req, timeout=15).read()


def ask_modem(port, command):
    import serial
    with serial.Serial(port, 115200, timeout=0.3, write_timeout=3) as s:
        s.dtr = s.rts = True
        s.reset_input_buffer()
        s.write(command.encode() + b"\r")
        out, end = b"", time.time() + 5
        while time.time() < end and b"OK\r" not in out and b"ERROR" not in out:
            out += s.read(256)
    return out.decode("ascii", "replace")


def verify():
    """Read-only comparison with the first router. Returns 0 only if every check could be made and passed."""
    results = []

    def check(name, job):
        try:
            ok, note = job()
        except Exception as e:
            ok, note = None, f"could not check: {e}"
        results.append(ok)
        print({True: "PASS ", False: "FAIL ", None: "SKIP "}[ok], name, "-", note)

    image = (FW / "webres_panel.bin").read_bytes()

    def page(path):
        at, size = WEB[path]
        got, want = web_get(path), image[at : at + size]
        if got == want:
            return True, "identical to the kit"
        if want.strip() in got:
            return True, "the kit's page; something on this PC (an ad blocker?) added to it"
        if path == "/" and b"jquery.min.js?v=" in got:
            return None, "the panel, but altered on the way (ad blocker?) or another build"
        return False, "not the kit's file"

    def mode():
        m = re.search(r"netType(?:\u003e|\W)+(\d)", web_get("/jsonp_internetconn?callback=cb").decode("utf8", "replace"))
        if not m:
            return None, "the router did not report its mode"
        names = {"2": "4G only", "1": "3G and 2G", "0": "2G only"}
        return m[1] == "2", names.get(m[1], m[1]) + ("" if m[1] == "2" else " is selected. Choose 4G only on Overview, wait a minute")

    def modem():
        at, dl = ports()
        if not at:
            return None, "plug in USB and wait for SPRD AT"
        m = re.search(r"SPTESTMODEM:?\s*(\d+)", ask_modem(at, "AT+SPTESTMODEM?"))
        if not m:
            return None, "the modem did not answer"
        return m[1] == "3", {"3": "modem is locked to 4G", "6": "modem is on automatic: the 4G lock is NOT installed"}.get(
            m[1], f"modem mode {m[1]}, expected 3")

    def registered():
        at, _ = ports()
        if not at:
            return None, "plug in USB and wait for SPRD AT"
        m = re.search(r"CEREG:\s*\d+,\s*(\d+)", ask_modem(at, "AT+CEREG?"))
        if not m:
            return None, "the modem did not answer"
        return m[1] in "15", "registered on 4G" if m[1] in "15" else "no 4G here right now (signal or SIM)"

    for path in WEB:
        check("page " + path, lambda: page(path))
    check("selected mode", mode)
    check("4G lock", modem)
    check("4G network", registered)
    if all(results):
        print("\nSAME AS THE FIRST ROUTER: panel, mode and 4G lock all match.")
        return 0
    print("\nNOT CONFIRMED. See the FAIL and SKIP lines above. Nothing was changed.")
    return 2


def main(argv):
    what = argv[1] if len(argv) == 2 else ""
    if what not in ("check", "install", "restore", "reboot", "verify"):
        print(__doc__)
        return 1
    try:
        import serial  # noqa: F401
    except ImportError:
        print("pyserial is missing. Run:  python -m pip install pyserial")
        return 1
    link = None
    try:
        kit_files()
        if what == "verify":
            return verify()
        if what in ("install", "restore"):
            print("Keep USB connected and the battery in and above 50%. This takes about 3 minutes.")
            if input("Type YES to continue: ").strip().upper() != "YES":
                return 1
        link = connect()
        if what != "reboot":
            change(link, {"check": None, "install": "modified", "restore": "stock"}[what])
        return 0
    except Stop as e:
        print("\nSTOPPED:", e)
        return 2
    except (Exception, KeyboardInterrupt) as e:
        print("\nSTOPPED:", e or type(e).__name__)
        if link and link.hold:
            print("A write was cut off. After the steps below, type SAME when asked.")
        if link or not isinstance(e, EOFError):
            print(POWER_CYCLE)
        return 3
    finally:
        # never restart a router that is half written
        if link and not link.hold:
            link.reset()


if __name__ == "__main__":
    sys.exit(main(sys.argv))
