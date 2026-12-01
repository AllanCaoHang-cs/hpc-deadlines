#!/usr/bin/env python3
"""Sync upstream conference YAML from ccfddl/ccf-deadlines (MIT license)."""
import datetime
import json
import pathlib
import sys
import urllib.request

import yaml

ROOT = pathlib.Path(__file__).resolve().parent.parent
RAW = "https://raw.githubusercontent.com/ccfddl/ccf-deadlines/main/"


def load_venues():
    return yaml.safe_load((ROOT / "data/venues.yml").read_text())


def upstream_urls(venues):
    return [(c["id"], RAW + c["upstream"]) for c in venues["conferences"]]


def validate_yaml(text):
    data = yaml.safe_load(text)
    if not isinstance(data, list) or not data or "confs" not in data[0]:
        raise ValueError("not a ccf-deadlines conference YAML")
    return data


def fetch(url, timeout=30):
    req = urllib.request.Request(url, headers={"User-Agent": "hpc-deadlines-sync"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read().decode("utf-8")


def upstream_commit():
    try:
        return json.loads(fetch("https://api.github.com/repos/ccfddl/ccf-deadlines/commits/main"))["sha"]
    except Exception:
        return None


def main():
    venues = load_venues()
    dest = ROOT / "data/upstream"
    dest.mkdir(parents=True, exist_ok=True)
    failures = []
    for cid, url in upstream_urls(venues):
        try:
            text = fetch(url)
            validate_yaml(text)
            (dest / f"{cid}.yml").write_text(text)
            print(f"ok {cid}")
        except Exception as e:
            failures.append(cid)
            print(f"FAIL {cid}: {e}", file=sys.stderr)
    meta = {
        "repo": "ccfddl/ccf-deadlines",
        "commit": upstream_commit(),
        "synced_at": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"),
    }
    (dest / "_meta.json").write_text(json.dumps(meta, indent=2))
    if failures:
        print(f"sync failed for: {failures}", file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()