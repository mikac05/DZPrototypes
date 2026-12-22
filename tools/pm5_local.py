"""Start the synthetic PM preview with python tools/pm5_local.py."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit
import mimetypes

root = Path(__file__).resolve().parents[1]
client = "/client/polymarket/"
files = {client + f for f in ("self.html", "team.html", "pm5.js", "pm5.css",
                              "pm5-book.js", "pm5-rules.js", "zh-cn.js", "ops.js", "ops.css", "reports.js")}
files.add("/backoffice/polymarket/self.html")


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        url = urlsplit(self.path).path
        if url == "/":
            self.send_response(302)
            self.send_header("Location", client + "team.html")
            self.end_headers()
            return
        if url not in files:
            self.send_error(404)
            return
        try:
            content = (root / url[1:]).read_bytes()
        except FileNotFoundError:
            self.send_error(404)
            return
        self.send_response(200)
        self.send_header("Content-Type", ("text/javascript" if url.endswith(".js")
                         else mimetypes.guess_type(url)[0]) + "; charset=utf-8")
        self.send_header("Content-Length", str(len(content)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(content)


if __name__ == "__main__":
    ThreadingHTTPServer(("127.0.0.1", 58765), Handler).serve_forever()
