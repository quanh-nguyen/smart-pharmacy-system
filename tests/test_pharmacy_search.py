"""Regression coverage for the current customer search and map."""
from playwright.sync_api import expect
from browser_case import BrowserCase, PHARMACIES


class PharmacySearchTests(BrowserCase):
    def search(self, query="21.028,105.834"):
        self.page.goto(self.base)
        field = self.page.locator("#hero-location")
        field.fill(query)
        field.press("Enter")

    def results(self, count=3):
        expect(self.page.locator(".pharmacy-card")).to_have_count(count)
        expect(self.page.locator("[data-map-status]")).to_contain_text(f"{count} điểm")
        expect(self.page.locator("#view-search [type=submit]")).to_be_enabled()

    def test_bbox_query_and_all_geometry_types(self):
        self.search()
        self.results()
        self.assertEqual(len(self.requests), 1)
        host, query = self.requests[0]
        self.assertEqual(host, "overpass-api.de")
        for tag in ['"amenity"="pharmacy"', '"healthcare"="pharmacy"', '"shop"', 'out center']:
            self.assertIn(tag, query)
        expect(self.page.locator(".pharmacy-card").first).to_contain_text("gần nhất")
        expect(self.page.locator(".pharmacy-card").last).to_contain_text("thứ ba")

    def test_hedged_backup(self):
        self.primary = "hold"
        self.search()
        self.results()
        self.assertEqual(len(self.requests), 2)

    def test_incomplete_source_uses_backup(self):
        self.primary = "partial"
        self.backup_payload = {"elements": PHARMACIES["elements"][:1]}
        self.search()
        self.results(1)
        self.assertEqual(len(self.requests), 2)

    def test_http_failure_and_retry(self):
        self.primary = "rate_limited"
        self.backup = "http_error"
        self.search()
        expect(self.page.locator("[data-results]")).to_contain_text("Không thể tải")
        self.primary = "success"
        self.page.locator("#search-location").press("Enter")
        self.results()
        self.assertEqual(len(self.requests), 3)

    def test_both_sources_time_out(self):
        self.primary = self.backup = "hold"
        self.search()
        expect(self.page.locator("[data-results]")).to_contain_text("Không thể tải", timeout=12000)
        expect(self.page.locator("#view-search [type=submit]")).to_be_enabled()

    def test_cache_survives_reload(self):
        self.search()
        self.results()
        self.page.reload()
        self.page.locator("#search-location").fill("21.028,105.834")
        self.page.locator("#search-location").press("Enter")
        self.results()
        self.assertEqual(len(self.requests), 1)

    def test_storage_unavailable(self):
        self.page.add_init_script("Object.defineProperty(window,'localStorage',{get(){throw Error('blocked')}})")
        self.search()
        self.results()

    def test_address_and_radius_change(self):
        self.payload = {"elements": PHARMACIES["elements"] + [
            {"type": "node", "id": 4, "lat": 21.065, "lon": 105.834,
             "tags": {"amenity": "pharmacy", "name": "Xa"}}]}
        self.search("12 Browser Test Street")
        self.results()
        self.page.locator("#search-radius").select_option("5000")
        self.results(4)
        self.assertEqual(self.geocode_requests, 1)

    def test_location_permission(self):
        self.page.goto(self.base)
        self.page.locator("#view-home [data-geolocate]").first.click()
        self.results()
        self.assertEqual(self.geocode_requests, 0)

    def test_published_hanoi_catalog(self):
        self.serve_real_catalog = True
        self.search("Hà Nội")
        expect(self.page.locator(".pharmacy-card").first).to_be_visible()
        self.assertEqual(self.requests, [])

    def test_catalog_filters_distant_stores(self):
        self.use_catalog(PHARMACIES["elements"] + [
            {"type": "node", "id": 4, "lat": 21.5, "lon": 105.834,
             "tags": {"amenity": "pharmacy", "name": "Xa"}}])
        self.search()
        self.results()
        self.assertEqual(self.requests, [])

    def test_empty_catalog(self):
        self.use_catalog([])
        self.search()
        self.results(0)
        self.assertEqual(self.requests, [])

    def test_slow_catalog(self):
        self.use_catalog([])
        self.catalog_mode = "hold"
        self.search()
        self.results()
        self.assertEqual(len(self.requests), 1)

    def test_incomplete_catalog(self):
        self.use_catalog([])
        self.catalog["complete"] = False
        self.search()
        self.results()
        self.assertEqual(len(self.requests), 1)

    def test_uncovered_location(self):
        self.use_catalog([])
        self.catalog["bounds"] = [10, 104, 11, 106]
        self.search()
        self.results()
        self.assertEqual(len(self.requests), 1)

    def test_demo_pin_approval_and_chat(self):
        self.page.add_init_script("""localStorage.setItem('sp_pharmacy_submissions_v1',
          JSON.stringify(['approved','pending','rejected'].map(status => ({
            id:status, status, name:'Demo '+status, address:'Khác vị trí ghim',
            lat:21.028, lng:105.834
          }))))""")
        self.search()
        self.results(4)
        store = self.page.locator(".pharmacy-card").filter(has_text="Demo approved")
        store.get_by_text("Nhắn tin", exact=True).click()
        self.page.locator("#message-input").fill("Xin chào")
        self.page.locator("#message-input").press("Enter")
        expect(self.page.locator("[data-messages]")).to_contain_text("Xin chào")

    def test_directions_and_clear(self):
        self.page.route("https://router.project-osrm.org/**", lambda route: route.fulfill(json={
            "code": "Ok", "routes": [{"duration": 300, "distance": 1200, "legs": [],
                "geometry": {"type": "LineString", "coordinates": [[105.834, 21.028], [105.8341, 21.0281]]}}]
        }))
        self.search()
        self.results()
        expect(self.page.locator("#search-map .leaflet-marker-icon")).to_have_count(3)
        self.page.get_by_text("Chỉ đường", exact=True).first.click()
        expect(self.page.locator("[data-directions-summary]")).to_contain_text("1.2 km")
        self.page.locator("[data-clear-directions]").click()
        expect(self.page.locator("[data-directions-panel]")).to_be_hidden()

    def test_route_failure_keeps_results(self):
        self.search()
        self.results()
        self.page.get_by_text("Chỉ đường", exact=True).first.click()
        expect(self.page.locator("[data-directions-status]")).to_contain_text("Không thể tải")
        self.results()

    def test_expired_cache_is_not_reused(self):
        self.search()
        self.results()
        self.page.evaluate("""() => {
            const key = 'smartPharmacyNearbyCache_v1';
            const rows = JSON.parse(localStorage.getItem(key));
            rows[0].savedAt = 0;
            localStorage.setItem(key, JSON.stringify(rows));
        }""")
        self.payload = {"elements": PHARMACIES["elements"][:1]}
        self.page.locator("#search-location").press("Enter")
        self.results(1)
        self.assertEqual(len(self.requests), 2)

    def test_stale_search_cannot_overwrite_new_results(self):
        self.primary = "hold"
        with self.page.expect_request("https://overpass-api.de/**"):
            self.search()
        self.primary = "success"
        self.payload = {"elements": PHARMACIES["elements"][:1]}
        self.page.locator("#search-radius").select_option("5000")
        self.results(1)
        self.assertEqual(len(self.requests), 2)

    def test_missing_coordinates_are_filtered(self):
        self.payload = {"elements": PHARMACIES["elements"] + [
            {"type": "node", "id": 77, "tags": {"name": "Missing coordinates"}}]}
        self.search()
        self.results()
        expect(self.page.locator("[data-results]")).not_to_contain_text("Missing coordinates")

    def test_catalog_failure_and_empty_backup(self):
        self.primary = "remark"
        self.backup = "empty"
        self.search()
        self.results(0)
        self.assertEqual(len(self.requests), 2)
        expect(self.page.locator("[data-search-status]").first).to_contain_text("Không có nhà thuốc")

    def test_geolocation_denied_can_use_address(self):
        self.page.add_init_script("""navigator.geolocation.getCurrentPosition =
          (ok, fail) => fail({code: 1})""")
        self.page.goto(self.base)
        self.page.locator("#view-home [data-geolocate]").first.click()
        expect(self.page.locator("[data-search-status]").first).to_contain_text("chưa cho phép")
        self.assertEqual(self.requests, [])
        self.page.locator("#hero-location").fill("21.028,105.834")
        self.page.locator("#hero-location").press("Enter")
        self.results()
