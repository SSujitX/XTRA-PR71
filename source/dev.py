"""Preview dist/ on this PC. API calls go to the live router; calls that change settings are blocked
unless DEV_WRITE=1, so clicking around in a preview can't alter the device."""
import os, urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
DIST = Path(__file__).parent / "dist"
TYPES = {"html": "text/html", "css": "text/css", "js": "application/javascript"}
READ = {"jsonp_dashboard", "jsonp_internetconn", "jsonp_statistics", "jsonp_device_management_all", "jsonp_uapxb_wlan_security_settings",
        "jsonp_datausagestatus", "jsonp_pin_apn_setting", "jsonp_lan", "jsonp_usbstatus1", "jsonp_macfilterslist", "jsonp_locale",
        "PageList", "ContactList", "adminLogin", "messageback", "ussdback"}

class H(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    def log_message(self, *a): pass
    def out(self, code, body, ctype):
        self.send_response(code); self.send_header("Content-Type", ctype + "; charset=UTF-8")
        self.send_header("Content-Length", str(len(body))); self.send_header("Cache-Control", "no-store"); self.end_headers(); self.wfile.write(body)
    def do_GET(self):
        path = self.path.split("?")[0].lstrip("/") or "main.html"
        f = DIST / path
        if path in ("main.html", "css/styles_mini.css", "js/rel/jquery.min.js"):
            return self.out(200, f.read_bytes(), TYPES[path.rsplit(".", 1)[1]])
        if path not in READ and os.environ.get("DEV_WRITE") != "1":
            print("BLOCKED", self.path, flush=True)
            return self.out(200, b'cb({"state":1})', "application/javascript")
        try:
            with urllib.request.urlopen("http://192.168.0.1" + self.path, timeout=15) as r:
                self.out(200, r.read(), "application/javascript")
        except Exception as e:
            self.out(502, str(e).encode(), "text/plain")

ThreadingHTTPServer(("127.0.0.1", 9292), H).serve_forever()
