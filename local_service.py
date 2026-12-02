"""Opt-in loopback QA service. Keep simulated events separate from opt-in local export handoffs."""
import argparse
import functools
import hashlib
import http.cookies
import http.server
import json
import re
import secrets
import sqlite3
import time
from contextlib import contextmanager
from pathlib import Path

from serve import APP, Handler

PERIOD = 3600
RETENTION = 7 * 86400
SESSION_COOKIE = "rpm-local-session"
UUID = re.compile(r"[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}")
PROTECTED_FILES = {"dev.js", "dev-library.js"}
PROTECTED_DIRS = {"research", "lab"}


def digest(value):
    return hashlib.sha256(value.encode("ascii")).hexdigest()


class Store:
    def __init__(self, path, clock=time.time, assets=()):
        self.path = path
        self.clock = clock
        self.assets = frozenset(assets)
        with self.db() as db:
            db.executescript("""
              CREATE TABLE IF NOT EXISTS invite (code TEXT PRIMARY KEY, expires INTEGER NOT NULL);
              CREATE TABLE IF NOT EXISTS session (token TEXT PRIMARY KEY, code TEXT NOT NULL, expires INTEGER NOT NULL);
              CREATE TABLE IF NOT EXISTS event (id TEXT PRIMARY KEY, format TEXT NOT NULL, stamp INTEGER NOT NULL);
              CREATE TABLE IF NOT EXISTS verified (id TEXT PRIMARY KEY, format TEXT NOT NULL, channel TEXT NOT NULL,
                  assets TEXT NOT NULL, stamp INTEGER NOT NULL);
              CREATE TABLE IF NOT EXISTS rate (bucket TEXT, window INTEGER, count INTEGER, PRIMARY KEY(bucket,window));
            """)

    @contextmanager
    def db(self):
        db = sqlite3.connect(self.path, isolation_level="IMMEDIATE")
        try:
            with db:
                yield db
        finally:
            db.close()

    def invite(self, duration=PERIOD):
        code = secrets.token_urlsafe(24)
        with self.db() as db:
            db.execute("INSERT INTO invite VALUES (?, ?)", (digest(code), int(self.clock()) + duration))
        return code

    def revoke(self, code):
        with self.db() as db:
            db.execute("DELETE FROM invite WHERE code=?", (digest(code),))

    def login(self, code):
        now = int(self.clock())
        if not isinstance(code, str) or not re.fullmatch(r"[a-zA-Z0-9_-]{32}", code):
            return None
        token = secrets.token_urlsafe(32)
        with self.db() as db:
            db.execute("DELETE FROM session WHERE expires<=? OR code NOT IN (SELECT code FROM invite WHERE expires>?)", (now, now))
            row = db.execute("INSERT INTO session SELECT ?,code,MIN(expires,?) FROM invite WHERE code=? AND expires>?",
                             (digest(token), now + PERIOD, digest(code), now))
            return token if row.rowcount else None

    def active(self, token):
        if not re.fullmatch(r"[a-zA-Z0-9_-]{43}", token):
            return False
        now = int(self.clock())
        with self.db() as db:
            return bool(db.execute("""SELECT 1 FROM session JOIN invite USING(code)
                WHERE token=? AND session.expires>? AND invite.expires>?""", (digest(token), now, now)).fetchone())

    def logout(self, token):
        if re.fullmatch(r"[a-zA-Z0-9_-]{43}", token):
            with self.db() as db:
                db.execute("DELETE FROM session WHERE token=?", (digest(token),))

    def allowed(self, bucket, limit):
        window = int(self.clock()) // 60
        with self.db() as db:
            db.execute("DELETE FROM rate WHERE window < ?", (window - 1,))
            db.execute("""INSERT INTO rate VALUES(?,?,1)
                ON CONFLICT(bucket,window) DO UPDATE SET count=count+1""", (bucket, window))
            return db.execute("SELECT count FROM rate WHERE bucket=? AND window=?", (bucket, window)).fetchone()[0] <= limit

    def count(self, job):
        if (not isinstance(job, dict) or set(job) != {"id", "format", "mode"} or job["mode"] != "synthetic" or
                job["format"] not in ("bps", "nds", "gba") or
                not isinstance(job["id"], str) or not UUID.fullmatch(job["id"])):
            raise ValueError("Invalid synthetic export handoff.")
        now = int(self.clock())
        with self.db() as db:
            db.execute("DELETE FROM event WHERE stamp<=?", (now - RETENTION,))
            prior = db.execute("SELECT format FROM event WHERE id=?", (job["id"],)).fetchone()
            if prior and prior[0] != job["format"]:
                raise ValueError("A job ID cannot change format.")
            return bool(db.execute("INSERT OR IGNORE INTO event VALUES (?, ?, ?)", (job["id"], job["format"], now)).rowcount)

    def totals(self):
        with self.db() as db:
            db.execute("DELETE FROM event WHERE stamp<=?", (int(self.clock()) - RETENTION,))
            rows = db.execute("SELECT format,COUNT(*) FROM event GROUP BY format").fetchall()
        return {**dict.fromkeys(("bps", "nds", "gba"), 0), **dict(rows)}

    def verified(self, job):
        if (not isinstance(job, dict) or set(job) != {"id", "format", "channel", "assets"} or
                not isinstance(job["id"], str) or not UUID.fullmatch(job["id"]) or
                job["format"] not in ("bps", "nds", "gba") or job["channel"] not in ("download", "file") or
                not isinstance(job["assets"], list) or len(job["assets"]) > 256 or
                any(not isinstance(asset, str) or asset not in self.assets for asset in job["assets"]) or
                len(set(job["assets"])) != len(job["assets"])):
            raise ValueError("Invalid local export handoff.")
        signature = (job["format"], job["channel"], json.dumps(sorted(job["assets"])))
        now = int(self.clock())
        with self.db() as db:
            db.execute("DELETE FROM verified WHERE stamp<=?", (now - RETENTION,))
            prior = db.execute("SELECT format,channel,assets FROM verified WHERE id=?", (job["id"],)).fetchone()
            if prior and prior != signature:
                raise ValueError("A job ID cannot change its handoff details.")
            return bool(db.execute("INSERT OR IGNORE INTO verified VALUES (?, ?, ?, ?, ?)",
                                   (job["id"], *signature, now)).rowcount)

    def usage(self):
        formats = {kind: {"download": 0, "file": 0} for kind in ("bps", "nds", "gba")}
        assets = {}
        with self.db() as db:
            db.execute("DELETE FROM verified WHERE stamp<=?", (int(self.clock()) - RETENTION,))
            for kind, channel, ids in db.execute("SELECT format,channel,assets FROM verified"):
                formats[kind][channel] += 1
                for asset in json.loads(ids):
                    assets[asset] = assets.get(asset, 0) + 1
        return {"formats": formats, "assets": assets}


class LocalHandler(Handler):
    def __init__(self, *args, store, **kwargs):
        self.store = store
        super().__init__(*args, **kwargs)

    def session(self):
        cookie = http.cookies.SimpleCookie()
        try:
            cookie.load(self.headers.get("Cookie", ""))
        except http.cookies.CookieError:
            return ""
        return cookie[SESSION_COOKIE].value if SESSION_COOKIE in cookie else ""

    def reply(self, body, status=200, cookie=None):
        data = json.dumps(body).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Content-Length", str(len(data)))
        if cookie is not None:
            max_age = PERIOD if cookie else 0
            self.send_header("Set-Cookie", f"{SESSION_COOKIE}={cookie}; Path=/; Max-Age={max_age}; HttpOnly; SameSite=Strict")
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(data)

    def send_head(self):
        path = Path(self.translate_path(self.path)).resolve()
        root = Path(self.directory).resolve()
        try:
            parts = path.relative_to(root).parts
        except ValueError:
            return self.send_error(404)
        if path.is_dir() and parts and parts[0] not in PROTECTED_DIRS:
            return self.send_error(404)
        protected = parts and (parts[0] in PROTECTED_DIRS or parts[0] in PROTECTED_FILES)
        if protected and not self.store.active(self.session()):
            return self.send_error(403)
        if protected:
            self._private = True
        return super().send_head()

    def end_headers(self):
        if getattr(self, "_private", False):
            self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def do_GET(self):
        if self.path == "/__rpm/status":
            unlocked = self.store.active(self.session())
            return self.reply({"mode": "local-test", "unlocked": unlocked,
                               **({"totals": self.store.totals(), "verified": self.store.usage()} if unlocked else {})})
        super().do_GET()

    def do_POST(self):
        origin = f"http://127.0.0.1:{self.server.server_port}"
        if self.headers.get("Origin") != origin or self.headers.get("Host") != origin.split("//", 1)[1]:
            return self.reply({"error": "Same-origin requests required."}, 403)
        if self.path not in ("/__rpm/login", "/__rpm/logout", "/__rpm/synthetic", "/__rpm/handoff"):
            return self.reply({"error": "Unknown test endpoint."}, 404)
        if not self.store.allowed(self.path, 10 if self.path == "/__rpm/login" else 60):
            return self.reply({"error": "Try again in a minute."}, 429)
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length <= 24576 or self.headers.get_content_type() != "application/json":
                raise ValueError()
            data = json.loads(self.rfile.read(length))
            if self.path == "/__rpm/login":
                token = self.store.login(data["code"]) if isinstance(data, dict) and set(data) == {"code"} else None
                return self.reply({"unlocked": bool(token)}, 200 if token else 403, token)
            if self.path == "/__rpm/logout":
                self.store.logout(self.session())
                return self.reply({"unlocked": False}, cookie="")
            if not self.store.active(self.session()):
                return self.reply({"error": "Unlock local QA first."}, 403)
            return self.reply({"counted": self.store.verified(data) if self.path == "/__rpm/handoff" else self.store.count(data)})
        except (ValueError, KeyError, TypeError):
            return self.reply({"error": "Invalid request."}, 400)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--db", type=Path, required=True, help="Local SQLite QA database outside the app directory")
    parser.add_argument("--port", type=int, default=8766)
    parser.add_argument("--revoke", action="store_true", help="Read one invite from standard input and revoke it")
    args = parser.parse_args()
    target = args.db.expanduser().resolve()
    if Path(APP) == target or Path(APP) in target.parents:
        parser.error("Use a database path outside the served directory.")
    with (Path(APP) / "library" / "library.json").open(encoding="utf-8") as file:
        catalog = json.load(file)
    lists = [catalog["items"], catalog["platforms"]["models"], catalog["battle"]["scenes"], catalog["battle"]["sets"]]
    assets = {"lapras-2d", "fly-no-effects", *(item["id"] for entries in lists for item in entries)}
    store = Store(target, assets=assets)
    if args.revoke:
        store.revoke(input("Invite to revoke: ").strip())
        return
    handler = functools.partial(LocalHandler, store=store, directory=APP)
    with http.server.ThreadingHTTPServer(("127.0.0.1", args.port), handler) as server:
        print(f"Local synthetic QA: http://127.0.0.1:{server.server_port}/?local-service-test", flush=True)
        print(f"Local test invite (expires in one hour): {store.invite()}", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
