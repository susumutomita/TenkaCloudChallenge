"""Single-user loopback preview. No persisted state, arbitrary paths or commands."""
import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from judge import simulate

WEB = Path(__file__).with_name("web")
FILES = {"/": ("index.html", "text/html"), "/view.js": ("view.js", "text/javascript"),
         "/style.css": ("style.css", "text/css")}
INITIAL = dict(open=True, edit=True, delete=True, special=True, name=False,
               phone=True, arrival=True)


class Preview(BaseHTTPRequestHandler):
    def reply(self, data, mime):
        self.send_response(200)
        self.send_header("Content-Type", mime + "; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Security-Policy", "default-src 'self'; frame-ancestors 'none'")
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if self.path not in FILES:
            return self.send_error(404)
        name, mime = FILES[self.path]
        self.reply((WEB / name).read_bytes(), mime)

    def do_POST(self):
        host = f"127.0.0.1:{self.server.server_port}"
        if (self.path != "/observe" or self.headers.get("Host") != host
                or self.headers.get("Origin") != "http://" + host
                or self.headers.get("Content-Type") != "application/json"):
            return self.send_error(403)
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if not 0 < size <= 512:
                return self.send_error(400)
            data = json.loads(self.rfile.read(size))
            if data == "start":
                data = INITIAL
            if (not isinstance(data, dict) or data.keys() != INITIAL.keys()
                    or any(type(v) is not bool for v in data.values())):
                return self.send_error(400)
        except ValueError:
            return self.send_error(400)
        self.reply(json.dumps(dict(settings=data, **simulate(data))).encode(), "application/json")


if __name__ == "__main__":
    with ThreadingHTTPServer(("127.0.0.1", 8091), Preview) as server:
        print("http://127.0.0.1:8091/", flush=True)
        server.serve_forever()
