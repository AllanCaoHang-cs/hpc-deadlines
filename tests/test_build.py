import datetime
import json
import pathlib
import sys
import unittest

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))


class TestRoster(unittest.TestCase):
    def test_venues_roster(self):
        import build
        venues = build.load_yaml(ROOT / "data/venues.yml")
        self.assertEqual(len(venues["conferences"]), 11)
        self.assertEqual(len(venues["journals"]), 5)
        stars = {c["id"] for c in venues["conferences"] if c.get("star")}
        self.assertEqual(stars, {"sc", "ppopp", "icpp", "ics", "ipdps", "hpcc", "ica3pp"})
        jstars = {j["id"] for j in venues["journals"] if j.get("star")}
        self.assertEqual(jstars, {"tpds", "jpdc", "thpc"})

    def test_cas2025(self):
        import build
        venues = build.load_yaml(ROOT / "data/venues.yml")
        cas = {j["id"]: j["cas2025"] for j in venues["journals"]}
        self.assertEqual((cas["tpds"]["category"], cas["tpds"]["zone"], cas["tpds"]["top"]), ("计算机科学", 2, True))
        self.assertEqual((cas["taco"]["category"], cas["taco"]["zone"], cas["taco"]["top"]), ("计算机科学", 3, False))
        self.assertEqual((cas["jpdc"]["category"], cas["jpdc"]["zone"], cas["jpdc"]["top"]), ("计算机科学", 3, False))
        self.assertEqual((cas["parco"]["category"], cas["parco"]["zone"], cas["parco"]["top"]), ("计算机科学", 3, False))
        self.assertEqual((cas["thpc"]["category"], cas["thpc"]["zone"], cas["thpc"]["top"]), ("计算机科学", 4, False))
        for j in venues["journals"]:
            self.assertTrue(j["cas2025"].get("sub"))
            self.assertTrue(j.get("oa"))
            self.assertTrue(j.get("review"))


class TestSync(unittest.TestCase):
    def test_upstream_urls(self):
        import sync
        venues = sync.load_venues()
        urls = sync.upstream_urls(venues)
        self.assertEqual(len(urls), 11)
        self.assertIn(("ics", "https://raw.githubusercontent.com/ccfddl/ccf-deadlines/main/conference/DS/ics.yml"), urls)

    def test_validate_yaml_rejects_garbage(self):
        import sync
        with self.assertRaises(Exception):
            sync.validate_yaml("title: [unclosed")
        sync.validate_yaml("- title: ICS\n  confs: []\n")


class TestTimezone(unittest.TestCase):
    def test_aoe(self):
        import build
        dt = build.parse_deadline("2026-12-07 23:59:59", "AoE")
        self.assertEqual(dt, datetime.datetime(2026, 12, 8, 11, 59, 59, tzinfo=datetime.timezone.utc))

    def test_utc_plus8(self):
        import build
        dt = build.parse_deadline("2026-12-07 23:59:59", "UTC+8")
        self.assertEqual(dt, datetime.datetime(2026, 12, 7, 15, 59, 59, tzinfo=datetime.timezone.utc))

    def test_unknown_tz(self):
        import build
        with self.assertRaises(ValueError):
            build.parse_deadline("2026-12-07 23:59:59", "Mars/Olympus")


class TestMerge(unittest.TestCase):
    def setUp(self):
        self.base = {"title": "ICS", "confs": [
            {"id": "ics26", "year": 2026, "timeline": [{"deadline": "2025-12-16 23:59:59"}]},
            {"id": "ics27", "year": 2027, "timeline": [{"deadline": "2026-12-07 23:59:59"}]},
        ]}

    def test_override_replaces_timeline(self):
        import build
        ov = {"confs": [{"id": "ics27", "timeline": [{"deadline": "2026-12-10 23:59:59"}]}]}
        merged = build.merge_editions(self.base, ov)
        e27 = [e for e in merged["confs"] if e["id"] == "ics27"][0]
        self.assertEqual(e27["timeline"], [{"deadline": "2026-12-10 23:59:59"}])
        e26 = [e for e in merged["confs"] if e["id"] == "ics26"][0]
        self.assertEqual(e26["timeline"], [{"deadline": "2025-12-16 23:59:59"}])

    def test_override_adds_edition(self):
        import build
        ov = {"confs": [{"id": "ics28", "year": 2028, "timeline": []}]}
        self.assertEqual(len(build.merge_editions(self.base, ov)["confs"]), 3)

    def test_override_none(self):
        import build
        self.assertEqual(build.merge_editions(self.base, None), self.base)


class TestBuildOutput(unittest.TestCase):
    def test_build_full(self):
        import build
        if not (ROOT / "data/upstream/sc.yml").exists():
            self.skipTest("upstream data not synced yet")
        data = build.build()
        self.assertEqual(len(data["conferences"]), 11)
        self.assertEqual(len(data["journals"]), 5)
        ics = [c for c in data["conferences"] if c["id"] == "ics"][0]
        e27 = [e for e in ics["editions"] if e["year"] == 2027][0]
        self.assertTrue(any(t.get("deadline") == "2026-12-07 23:59:59" for t in e27["timeline"]))
        out = json.loads((ROOT / "site/data.json").read_text())
        self.assertEqual(len(out["conferences"]), 11)
        idx_path = ROOT / "site/catalog-deadlines.json"
        if (ROOT / "data/upstream/catalog-index.json").exists():
            self.assertTrue(idx_path.exists())
            idx = json.loads(idx_path.read_text())
            self.assertGreater(len(idx), 250)
        ics_text = (ROOT / "site/hpc-deadlines.ics").read_bytes().decode("utf-8")
        self.assertIn("BEGIN:VALARM", ics_text)
        self.assertIn("TRIGGER:-P1D", ics_text)
        for line in ics_text.split("\r\n"):
            self.assertLessEqual(len(line.encode("utf-8")), 75)


if __name__ == "__main__":
    unittest.main()