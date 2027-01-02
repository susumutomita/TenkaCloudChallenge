"""Single-user loopback preview. No persisted state, arbitrary paths or commands."""
import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from threading import Lock

from game import deploy, exchange

WEB = Path(__file__).with_name("web")
FILES = {"/": ("index.html", "text/html"), "/view.js": ("view.js", "text/javascript"),
         "/panel.js": ("panel.js", "text/javascript"), "/style.css": ("style.css", "text/css")}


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
            with self.server.lock:
                payload = self.server.observe(data)
        except ValueError:
            return self.send_error(400)
        self.reply(json.dumps(payload).encode(), "application/json")


class TeamServer(ThreadingHTTPServer):
    def observe(self, data):
        self.game, payload = exchange(self.game, data)
        return payload

    def __init__(self, port=0, *, game=None):
        super().__init__(("127.0.0.1", port), Preview)
        self.game = deploy() if game is None else game
        self.lock = Lock()


if __name__ == "__main__":
    with TeamServer(8091) as server:
        print("http://127.0.0.1:8091/", flush=True)
        server.serve_forever()
