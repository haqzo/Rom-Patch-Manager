#!/usr/bin/env python3
"""Local owner-test server, never publishes or uploads ROMs."""
from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from functools import partial
import webbrowser
import threading

here = Path(__file__).resolve().parent
app = here / "app"
if not app.is_dir():
    app = here.parents[1] / "app"
if not (app / "index.html").is_file():
    raise SystemExit("Cannot find app/index.html. Extract the entire owner-test ZIP.")
class Handler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map,
                      ".js": "text/javascript", ".mjs": "text/javascript",
                      ".json": "application/json", ".tex0": "application/octet-stream"}
    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()
server = ThreadingHTTPServer(("127.0.0.1", 18765), partial(Handler, directory=str(app)))
url = "http://127.0.0.1:18765/"
print("RPM OWNER TEST:", url, "\nKeep this terminal open; Ctrl+C stops it.")
threading.Timer(0.5, lambda: webbrowser.open(url)).start()
try:
    server.serve_forever()
except KeyboardInterrupt:
    pass
finally:
    server.server_close()
