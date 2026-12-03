#!/usr/bin/env python3
"""Build site/data.json from venues.yml + upstream YAML + local overrides."""
import datetime
import json
import pathlib
import re
import sys

import yaml

ROOT = pathlib.Path(__file__).resolve().parent.parent
TZ_RE = re.compile(r"^UTC([+-])(\d{1,2})(?::(\d{2}))?$")
DEADLINE_KEYS = ("abstract_deadline", "deadline", "rebuttal_deadline", "decision_deadline")


def load_yaml(path):
    return yaml.safe_load(pathlib.Path(path).read_text())


def tz_offset_minutes(tz):
    if tz == "AoE":
        return -12 * 60
    m = TZ_RE.match(tz)
    if not m:
        raise ValueError(f"unknown timezone: {tz!r}")
    sign = 1 if m.group(1) == "+" else -1
    return sign * (int(m.group(2)) * 60 + int(m.group(3) or 0))


def parse_deadline(s, tz):
    """'YYYY-MM-DD HH:MM:SS' in tz -> aware UTC datetime."""
    dt = datetime.datetime.strptime(s, "%Y-%m-%d %H:%M:%S")
    return dt.replace(tzinfo=datetime.timezone.utc) - datetime.timedelta(minutes=tz_offset_minutes(tz))


def merge_editions(base, override):
    """Field-level merge of one conference entry; editions matched by id, timeline replaced wholesale."""
    if not override:
        return base
    result = dict(base)
    for k, v in override.items():
        if k != "confs":
            result[k] = v
    by_id = {e["id"]: dict(e) for e in result.get("confs", [])}
    order = [e["id"] for e in result.get("confs", [])]
    for oe in override.get("confs", []):
        if oe["id"] in by_id:
            by_id[oe["id"]].update(oe)
        else:
            by_id[oe["id"]] = dict(oe)
            order.append(oe["id"])
    result["confs"] = [by_id[i] for i in order]
    return result


def build(root=ROOT):
    root = pathlib.Path(root)
    venues = load_yaml(root / "data/venues.yml")
    upstream_dir = root / "data/upstream"
    override_dir = root / "data/overrides"
    meta_path = upstream_dir / "_meta.json"
    meta = json.loads(meta_path.read_text()) if meta_path.exists() else {}
    conferences = []
    for v in venues["conferences"]:
        up_path = upstream_dir / f"{v['id']}.yml"
        if not up_path.exists():
            raise FileNotFoundError(f"missing upstream data: {up_path} (run scripts/sync.py)")
        entry = load_yaml(up_path)[0]
        ov_path = override_dir / f"{v['id']}.yml"
        if ov_path.exists():
            ov = load_yaml(ov_path)
            entry = merge_editions(entry, ov[0] if isinstance(ov, list) else ov)
        up_ccf = entry.get("rank", {}).get("ccf")
        if up_ccf != v["ccf"]:
            print(f"WARNING {v['id']}: upstream CCF {up_ccf} != venues {v['ccf']} (venues wins)", file=sys.stderr)
        editions = []
        for e in entry.get("confs", []):
            tz = e.get("timezone", "AoE")
            for t in e.get("timeline", []):
                for key in DEADLINE_KEYS:
                    if key in t:
                        parse_deadline(t[key], tz)
            editions.append({
                "year": e["year"], "id": e["id"], "link": e.get("link", ""),
                "timezone": tz, "date": e.get("date", ""), "place": e.get("place", ""),
                "timeline": e.get("timeline", []),
            })
        editions.sort(key=lambda x: x["year"])
        conferences.append({
            "id": v["id"], "title": v["title"], "description": entry.get("description", ""),
            "ccf": v["ccf"], "star": bool(v.get("star")), "editions": editions,
            "intro": venues.get("intros", {}).get(v["id"], ""),
        })
    journals = []
    for j in venues["journals"]:
        jj = dict(j)
        jj["intro"] = venues.get("intros", {}).get(j["id"], "")
        journals.append(jj)
    data = {
        "generated_at": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"),
        "upstream": meta,
        "conferences": conferences,
        "journals": journals,
    }
    out = root / "site/data.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(data, ensure_ascii=False, indent=2))
    # 完整 CCF 目录（内置数据，MIT）+ 目录截稿索引（自选跟踪用）
    catalog_src = root / "data/ccf-2026.json"
    if catalog_src.exists():
        (root / "site/catalog.json").write_text(catalog_src.read_text())
    cat_idx_src = upstream_dir / "catalog-index.json"
    if cat_idx_src.exists():
        (root / "site/catalog-deadlines.json").write_text(cat_idx_src.read_text())
    # 可订阅日历（全部未来截稿，苹果/安卓/webcal 通用）
    (root / "site/hpc-deadlines.ics").write_bytes(build_ics(data).encode("utf-8"))
    return data


def fold_ics_line(line, limit=75):
    if len(line.encode("utf-8")) <= limit:
        return line
    out, cur, size = [], [], 0
    for ch in line:
        w = len(ch.encode("utf-8"))
        if size + w > limit and cur:
            out.append("".join(cur))
            cur, size = [" ", ch], 1 + w
        else:
            cur.append(ch)
            size += w
    if cur:
        out.append("".join(cur))
    return "\r\n".join(out)


def build_ics(data):
    now = datetime.datetime.now(datetime.timezone.utc)
    lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//hpc-deadlines//HPC Group//CN",
             "CALSCALE:GREGORIAN", "METHOD:PUBLISH", "X-WR-CALNAME:HPC 小组投稿日历",
             "REFRESH-INTERVAL;VALUE=DURATION:P1D", "X-PUBLISHED-TTL:P1D"]
    stamp = now.strftime("%Y%m%dT%H%M%SZ")
    for c in data["conferences"]:
        for ed in c["editions"]:
            tz = ed.get("timezone", "AoE")
            for t in ed.get("timeline", []):
                for key, label in (("abstract_deadline", "摘要截稿"), ("deadline", "全文截稿"), ("rebuttal_deadline", "Rebuttal 截止")):
                    if key not in t:
                        continue
                    dt = parse_deadline(t[key], tz)
                    if dt <= now:
                        continue
                    end = dt + datetime.timedelta(hours=1)
                    comment = f"（{t['comment']}）" if t.get("comment") else ""
                    summary = f"{c['title']} '{str(ed['year'])[2:]} {label}{comment}"
                    uid = f"{c['id']}-{ed['id']}-{key}-{t[key].replace(' ', '')}@hpc-deadlines"
                    lines += ["BEGIN:VEVENT", f"UID:{uid}", f"DTSTAMP:{stamp}",
                              f"DTSTART:{dt.strftime('%Y%m%dT%H%M%SZ')}", f"DTEND:{end.strftime('%Y%m%dT%H%M%SZ')}",
                              f"SUMMARY:{summary}", f"DESCRIPTION:{c['description']}",
                              "BEGIN:VALARM", "ACTION:DISPLAY", f"DESCRIPTION:{summary}（明日截止）",
                              "TRIGGER:-P1D", "END:VALARM", "END:VEVENT"]
    lines.append("END:VCALENDAR")
    return "\r\n".join(fold_ics_line(line) for line in lines)


if __name__ == "__main__":
    data = build()
    print(f"built {len(data['conferences'])} conferences, {len(data['journals'])} journals -> site/data.json")