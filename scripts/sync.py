#!/usr/bin/env python3
"""Sync upstream conference YAML from ccfddl/ccf-deadlines (MIT license)."""
import datetime
import json
import pathlib
import re
import sys
import tarfile
import tempfile
import urllib.request

import yaml

ROOT = pathlib.Path(__file__).resolve().parent.parent
RAW = "https://raw.githubusercontent.com/ccfddl/ccf-deadlines/main/"
TARBALL = "https://codeload.github.com/ccfddl/ccf-deadlines/tar.gz/refs/heads/main"
TZ_RE = re.compile(r"^UTC([+-])(\d{1,2})(?::(\d{2}))?$")
DEADLINE_KEYS = ("abstract_deadline", "deadline", "rebuttal_deadline", "decision_deadline")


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


def _norm(s):
    return re.sub(r"[^a-z0-9]", "", str(s or "").lower())


def _parse_ok(s, tz):
    if tz != "AoE" and not TZ_RE.match(str(tz)):
        return False
    try:
        datetime.datetime.strptime(str(s), "%Y-%m-%d %H:%M:%S")
        return True
    except Exception:
        return False


def build_catalog_index(catalog_path=ROOT / "data/ccf-2026.json", dest_path=ROOT / "data/upstream/catalog-index.json"):
    """Download ccf-deadlines tarball once and index conference deadlines matched against catalog entries."""
    catalog = json.loads(pathlib.Path(catalog_path).read_text())
    req = urllib.request.Request(TARBALL, headers={"User-Agent": "hpc-deadlines-sync"})
    with tempfile.NamedTemporaryFile(suffix=".tar.gz") as tmp:
        with urllib.request.urlopen(req, timeout=60) as r:
            tmp.write(r.read())
        tmp.flush()
        upstream = {}
        with tarfile.open(tmp.name, "r:gz") as tf:
            for m in tf.getmembers():
                if not (m.isfile() and "/conference/" in m.name and m.name.endswith(".yml")):
                    continue
                txt = tf.extractfile(m).read().decode("utf-8", errors="replace")
                try:
                    d = yaml.safe_load(txt)
                except Exception:
                    continue
                if not (isinstance(d, list) and d and isinstance(d[0], dict) and "confs" in d[0]):
                    continue
                e = d[0]
                eds = sorted(e.get("confs", []), key=lambda x: int(x.get("year") or 0))[-2:]
                cid = m.name.split("/")[-1][:-4]
                clean_eds = []
                for x in eds:
                    tz = x.get("timezone", "AoE")
                    tz_s = str(tz) if (tz == "AoE" or TZ_RE.match(str(tz))) else "AoE"
                    clean_tl = []
                    for t in x.get("timeline", []):
                        ct = {}
                        for k in DEADLINE_KEYS:
                            if k in t and _parse_ok(t[k], tz_s):
                                ct[k] = str(t[k])
                        if "comment" in t and ct:
                            ct["comment"] = str(t["comment"])
                        if ct:
                            clean_tl.append(ct)
                    clean_eds.append({
                        "year": int(x.get("year") or 0),
                        "id": str(x.get("id") or f"{cid}{x.get('year')}"),
                        "link": str(x.get("link") or ""),
                        "timezone": tz_s,
                        "date": str(x.get("date") or ""),
                        "place": str(x.get("place") or ""),
                        "timeline": clean_tl,
                    })
                upstream[cid] = {
                    "id": cid,
                    "title": str(e.get("title") or "").strip(),
                    "description": str(e.get("description") or ""),
                    "dblp": str(e.get("dblp") or ""),
                    "editions": clean_eds,
                }

    by_dblp = {_norm(v["dblp"]): v for v in upstream.values() if v["dblp"]}
    by_title = {_norm(v["title"]): v for v in upstream.values() if v["title"]}
    by_desc = {_norm(v["description"]): v for v in upstream.values() if v["description"]}
    out = {}
    for dom in catalog["domains"]:
        for r in ("A", "B", "C"):
            for it in dom["conferences"].get(r, []):
                url = it.get("url") or ""
                m = re.search(r"/conf/([^/]+)", url)
                slug = m.group(1) if m else ""
                hit = by_dblp.get(_norm(slug)) or by_title.get(_norm(it.get("abbr"))) or by_desc.get(_norm(it.get("full_name")))
                if not hit and "atc" in (it.get("abbr") or "").lower():
                    hit = by_title.get("atc")
                if hit:
                    key = f"{dom['id']}-conferences-{r}-{it['seq']}"
                    out[key] = {"upstream_id": hit["id"], "editions": hit["editions"]}
    pathlib.Path(dest_path).write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")))
    return out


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
    try:
        idx = build_catalog_index(ROOT / "data/ccf-2026.json", dest / "catalog-index.json")
        print(f"ok catalog-index ({len(idx)} conferences)")
    except Exception as e:
        print(f"WARN catalog-index: {e}", file=sys.stderr)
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