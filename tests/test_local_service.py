import functools
import http.client
import http.server
import json
import tempfile
import threading
import unittest
from pathlib import Path

from local_service import APP, LocalHandler, Store, RETENTION


class LocalServiceTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.now = 1800000000
        self.store = Store(Path(self.temp.name) / "test.sqlite", lambda: self.now, assets=("surf-wailmer", "lapras-2d"))
        handler = functools.partial(LocalHandler, store=self.store, directory=APP)
        self.server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
        threading.Thread(target=self.server.serve_forever, daemon=True).start()

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.temp.cleanup()

    def request(self, method, path, data=None, cookie=None, same_origin=True):
        client = http.client.HTTPConnection("127.0.0.1", self.server.server_port, timeout=5)
        headers = {"Origin": f"http://127.0.0.1:{self.server.server_port}" if same_origin else "https://example.test"}
        if cookie:
            headers["Cookie"] = cookie
        if data is not None:
            data = json.dumps(data)
            headers["Content-Type"] = "application/json"
        client.request(method, path, data, headers)
        response = client.getresponse()
        out = response.read()
        result = response.status, response.getheader("Set-Cookie"), out
        client.close()
        return result

    def login(self, code):
        status, cookie, _ = self.request("POST", "/__rpm/login", {"code": code})
        self.assertEqual(status, 200)
        self.assertIn("HttpOnly; SameSite=Strict", cookie)
        return cookie.split(";")[0]

    def test_protected_files_and_invite_lifecycle(self):
        self.assertEqual(self.request("GET", "/")[0], 200)
        for target in ("/dev.js", "/dev-library.js", "/research/explorer.html", "/%72esearch/explorer.html", "/lab/"):
            self.assertEqual(self.request("HEAD", target)[0], 403)
        code = self.store.invite(10)
        cookie = self.login(code)
        self.assertEqual(self.request("GET", "/dev.js", cookie=cookie)[0], 200)
        self.assertEqual(self.request("GET", "/research/explorer.html", cookie=cookie)[0], 200)
        self.assertEqual(self.request("POST", "/__rpm/logout", {}, cookie)[0], 200)
        self.assertEqual(self.request("GET", "/dev.js", cookie=cookie)[0], 403)
        cookie = self.login(code)
        self.store.revoke(code)
        self.assertEqual(self.request("GET", "/dev.js", cookie=cookie)[0], 403)
        expiry = self.store.invite(2)
        cookie = self.login(expiry)
        self.now += 3
        self.assertEqual(self.request("GET", "/dev.js", cookie=cookie)[0], 403)

    def test_wrong_invite_cross_origin_and_rate_limit(self):
        code = self.store.invite()
        self.assertEqual(self.request("POST", "/__rpm/login", {"code": code}, same_origin=False)[0], 403)
        for _ in range(10):
            self.assertEqual(self.request("POST", "/__rpm/login", {"code": "wrong"})[0], 403)
        self.assertEqual(self.request("POST", "/__rpm/login", {"code": code})[0], 429)
        self.now += 60
        self.login(code)

    def test_synthetic_counts_validate_deduplicate_and_expire(self):
        cookie = self.login(self.store.invite())
        path = "/__rpm/synthetic"
        job = {"id": "41aec3a1-cf79-4a05-85f0-98a802284a37", "mode": "synthetic", "format": "nds"}
        self.assertEqual(self.request("POST", path, job)[0], 403)
        for bad in ({**job, "name": "a.nds"}, {**job, "mode": "real"}, {**job, "format": "zip"}):
            self.assertEqual(self.request("POST", path, bad, cookie)[0], 400)
        for index, kind in enumerate(("nds", "bps", "gba")):
            event = {**job, "id": job["id"][:-1] + str(index), "format": kind}
            self.assertTrue(json.loads(self.request("POST", path, event, cookie)[2])["counted"])
            self.assertFalse(json.loads(self.request("POST", path, event, cookie)[2])["counted"])
        self.assertEqual(self.store.totals(), {"bps": 1, "nds": 1, "gba": 1})
        self.now += RETENTION
        self.assertEqual(self.store.totals(), {"bps": 0, "nds": 0, "gba": 0})

    def test_verified_usage_is_opt_in_authorized_and_separate_from_simulation(self):
        path = "/__rpm/handoff"
        event = {"id": "41aec3a1-cf79-4a05-85f0-98a802284a37", "format": "nds",
                 "channel": "download", "assets": ["surf-wailmer"]}
        self.assertEqual(self.request("POST", path, event)[0], 403)
        self.assertNotIn("verified", json.loads(self.request("GET", "/__rpm/status")[2]))
        cookie = self.login(self.store.invite())
        for payload in ({**event, "assets": ["local private asset"]},
                        {**event, "assets": ["surf-wailmer", "surf-wailmer"]},
                        {**event, "file": "my.nds"}):
            self.assertEqual(self.request("POST", path, payload, cookie)[0], 400)
        self.assertTrue(json.loads(self.request("POST", path, event, cookie)[2])["counted"])
        self.assertFalse(json.loads(self.request("POST", path, event, cookie)[2])["counted"])
        self.assertEqual(self.request("POST", path, {**event, "channel": "file"}, cookie)[0], 400)
        status = json.loads(self.request("GET", "/__rpm/status", cookie=cookie)[2])
        self.assertEqual(status["totals"]["nds"], 0)
        self.assertEqual(status["verified"]["formats"]["nds"], {"download": 1, "file": 0})
        self.assertEqual(status["verified"]["assets"], {"surf-wailmer": 1})
        self.now += RETENTION
        self.assertEqual(self.store.usage()["assets"], {})


if __name__ == "__main__":
    unittest.main()
