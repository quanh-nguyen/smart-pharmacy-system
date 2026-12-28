"""Browser regression tests; only external search responses and map tiles are simulated.

External network requests are intercepted by the browser context.
"""
import os
import shutil
import tarfile
import threading
import unittest
from datetime import datetime, timezone
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

from playwright.sync_api import Error, sync_playwright

ROOT = Path(__file__).resolve().parents[1] / "docs"
PHARMACIES = {"elements": [
    {"type": "node", "id": 1, "lat": 21.0281, "lon": 105.8341,
     "tags": {"amenity": "pharmacy", "name": "Nhà thuốc gần nhất"}},
    {"type": "way", "id": 2, "center": {"lat": 21.029, "lon": 105.835},
     "tags": {"healthcare": "pharmacy", "name": "Nhà thuốc trong tòa nhà"}},
    {"type": "relation", "id": 3, "center": {"lat": 21.03, "lon": 105.836},
     "tags": {"amenity": "pharmacy", "name": "Nhà thuốc thứ ba"}},
]}


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


class BrowserCase(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        archive = os.environ.get("LEAFLET_TARBALL", "/tmp/leaflet-1.9.4.tgz")
        with tarfile.open(archive) as source:
            cls.assets = {
                name: source.extractfile("package/dist/" + name).read()
                for name in ("leaflet.js", "leaflet.css")
            }
        cls.server = ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietHandler, directory=str(ROOT)))
        threading.Thread(target=cls.server.serve_forever, daemon=True).start()
        cls.base = f"http://127.0.0.1:{cls.server.server_port}"
        cls.playwright = sync_playwright().start()
        cls.browser = cls.playwright.chromium.launch(
            executable_path=os.environ.get("CHROMIUM_PATH") or shutil.which("chromium"),
            headless=True, args=["--no-sandbox"],
        )

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.playwright.stop()
        cls.server.shutdown()
        cls.server.server_close()

    def setUp(self):
        self.context = self.browser.new_context(
            geolocation={"latitude": 21.028, "longitude": 105.834}, permissions=["geolocation"]
        )
        self.page = self.context.new_page()
        self.context.set_default_timeout(5000)
        self.errors = []
        self.page.on("pageerror", lambda error: self.errors.append(str(error)))
        self.requests = []
        self.geocode_requests = 0
        self.held = []
        self.primary = "success"
        self.backup = "success"
        self.payload = PHARMACIES
        self.backup_payload = None
        self.catalog = None
        self.catalog_mode = "ready"
        self.serve_real_catalog = False
        self.catalog_held = []
        self.geocode = [{"lat": "21.028", "lon": "105.834", "type": "house", "display_name": "Hà Nội"}]
        self.context.route("**/*", self.route)

    def tearDown(self):
        # Finish deliberately stalled routes, including requests canceled by the app's AbortController.
        for route in self.held + self.catalog_held:
            try:
                route.abort()
            except Error:
                pass
        self.context.unroute_all(behavior="ignoreErrors")
        self.context.close()
        self.assertEqual(self.errors, [])

    def route(self, route):
        url = route.request.url
        if url.startswith(self.base + "/data/pharmacies/index.json") and self.serve_real_catalog:
            route.continue_()
        elif url.startswith(self.base + "/data/pharmacies/index.json") and self.catalog is None:
            # API regression tests must not depend on whether production snapshots were generated.
            route.fulfill(json={"version": 1, "datasets": []})
        elif url.startswith(self.base + "/data/pharmacies/index.json") and self.catalog is not None:
            route.fulfill(json={"version": 1, "datasets": [{
                "id": "test", "file": "test-catalog.json", "bounds": self.catalog["bounds"],
                "generatedAt": self.catalog["generatedAt"]
            }]})
        elif url.startswith(self.base + "/data/pharmacies/test-catalog.json"):
            if self.catalog_mode == "hold":
                self.catalog_held.append(route)
            else:
                route.fulfill(json=self.catalog)
        elif url.startswith(self.base):
            route.continue_()
        elif url.startswith("https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/"):
            name = url.rsplit("/", 1)[1]
            if name not in self.assets:
                return route.abort()
            route.fulfill(body=self.assets[name], headers={"Access-Control-Allow-Origin": "*"},
                          content_type="text/javascript" if name.endswith(".js") else "text/css")
        elif "/api/interpreter" in url:
            host = urlparse(url).hostname
            self.requests.append((host, parse_qs(route.request.post_data)["data"][0]))
            mode = self.primary if host == "overpass-api.de" else self.backup
            payload = self.payload if host == "overpass-api.de" or self.backup_payload is None else self.backup_payload
            if mode == "hold":
                self.held.append(route)
            elif mode == "http_error":
                route.fulfill(status=503, body="busy")
            elif mode == "rate_limited":
                route.fulfill(status=429, body="too many requests")
            elif mode == "remark":
                route.fulfill(json={"elements": [], "remark": "runtime error: Query timed out"})
            elif mode == "partial":
                route.fulfill(json={**payload, "remark": "runtime error: Query timed out"})
            elif mode == "empty":
                route.fulfill(json={"elements": []})
            else:
                route.fulfill(json=payload)
        elif "nominatim.openstreetmap.org" in url:
            self.geocode_requests += 1
            route.fulfill(json=self.geocode)
        else:
            route.abort()

    def use_catalog(self, elements=None):
        self.catalog = {
            "version": 1, "complete": True, "bounds": [20, 105, 22, 107],
            "generatedAt": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
            "elements": PHARMACIES["elements"] if elements is None else elements,
        }
