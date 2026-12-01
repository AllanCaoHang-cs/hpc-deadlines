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
        self.assertEqual(cas["tpds"], {"category": "计算机科学", "zone": 2, "top": True})
        self.assertEqual(cas["taco"], {"category": "计算机科学", "zone": 3, "top": False})
        self.assertEqual(cas["jpdc"], {"category": "计算机科学", "zone": 3, "top": False})
        self.assertEqual(cas["parco"], {"category": "计算机科学", "zone": 3, "top": False})
        self.assertEqual(cas["thpc"], {"category": "计算机科学", "zone": 4, "top": False})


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


if __name__ == "__main__":
    unittest.main()