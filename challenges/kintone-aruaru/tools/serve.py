#!/usr/bin/env python3
"""Run the exercise on this computer, without AWS, Docker or the Internet.

    python3 tools/serve.py                         practice mode on http://127.0.0.1:8080/
    python3 tools/serve.py --tenant < login.json   on a real kintone

It calls the same function that runs on AWS. Nothing is written to disk. Ctrl+C ends it.
"""
import argparse
import http.server
import pathlib
import secrets
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import build

from types import ModuleType


def load(seed, tenant=None):
    """The function exactly as template.yaml carries it. `tenant` is the login JSON, or None."""
    module = ModuleType("index")
    exec(compile(build.source(), "index.py", "exec"), module.__dict__)
    module.SEED = seed
    given = module.checked_tenant(tenant)
    module.tenant = lambda: given
    return module


def server(module, port=0):
    class Handler(http.server.BaseHTTPRequestHandler):
        def answer(self):
            body = self.rfile.read(int(self.headers.get("Content-Length") or 0)).decode()
            event = {"httpMethod": self.command, "path": self.path, "body": body or None}
            result = module.handler(event, None)
            data = result["body"].encode()
            self.send_response(result["statusCode"])
            for name, value in {**result["headers"], "Content-Length": len(data)}.items():
                self.send_header(name, str(value))
            self.end_headers()
            self.wfile.write(data)

        do_GET = do_POST = answer

        def log_message(self, *_):
            pass

    return http.server.ThreadingHTTPServer(("127.0.0.1", port), Handler)


if __name__ == "__main__":
    options = argparse.ArgumentParser()
    options.add_argument("--port", type=int, default=8080)
    options.add_argument("--tenant", action="store_true", help="read the kintone login from stdin")
    given = options.parse_args()
    module = load(secrets.token_hex(16), sys.stdin.read() if given.tenant else None)
    with server(module, given.port) as running:
        print(f"http://127.0.0.1:{running.server_port}/")
        try:
            running.serve_forever()
        except KeyboardInterrupt:
            pass
