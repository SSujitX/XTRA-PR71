"""Build the on-router UI into same-size slots of the web resource pack.
  python build.py          -> dist/ files + dist/webres_panel.bin
The base is always the untouched backup; every byte outside the three slots must stay identical."""
import base64, hashlib
from pathlib import Path
ROOT = Path(__file__).parent
SRC, DIST = ROOT / "src", ROOT / "dist"
DIST.mkdir(exist_ok=True)
BASE = ROOT.parent / "firmware" / "webres_original.bin"
SLOTS = {  # url: (offset, length)
    "main.html": (0x1E7ECC, 15091),
    "css/styles_mini.css": (0x130348, 91448),
    "js/rel/jquery.min.js": (0x146880, 95957),
}
rd = lambda n: (SRC / n).read_text(encoding="utf8")
css = rd("app.css").replace("@FONT@", "data:font/woff2;base64," + base64.b64encode((SRC / "inter-subset.woff2").read_bytes()).decode())
js = "\n".join(rd(n) for n in ("base.js", "api.js", "pages.js", "settings.js", "ussd.js", "messages.js", "shell.js"))
ver = hashlib.sha256((css + js).encode()).hexdigest()[:8]
files = {"main.html": rd("index.html").replace("@VER@", ver), "css/styles_mini.css": css, "js/rel/jquery.min.js": js}

base = BASE.read_bytes()
img = bytearray(base)
assert len(base) == 3145728
# each slot must hold exactly the stock file the router serves at that URL
for name, (off, size) in SLOTS.items():
    stock = (ROOT / "stock" / name.rsplit("/", 1)[-1]).read_bytes()
    assert len(stock) == size and base[off:off + size] == stock and base.count(stock) == 1, name
for name, text in files.items():
    off, size = SLOTS[name]
    data = text.encode("utf8")
    print(f"{name}: {len(data)} of {size} bytes")
    assert len(data) <= size, f"{name} too big by {len(data) - size}"
    assert b"\0" not in data
    data += b"\n" * (size - len(data))
    img[off:off + size] = data
    p = DIST / name
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_bytes(data)
inside = lambda i: any(o <= i < o + s for o, s in SLOTS.values())
assert len(img) == len(base) and all(inside(i) for i in range(len(base)) if img[i] != base[i])
(DIST / "webres_panel.bin").write_bytes(img)
print("built", ver, "sha256", hashlib.sha256(img).hexdigest()[:16])
