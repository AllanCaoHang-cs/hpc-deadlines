# HPC Deadlines 站点实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 建一个只收录 HPC 小组 16 个目标刊物的 ccfddl 风格截稿跟踪站，部署到 allancaohang-cs.github.io/hpc-deadlines。

**Architecture:** Python 数据管线（sync 拉上游 MIT YAML → build 合并本地覆盖 → data.json）+ 原生 HTML/JS 前端（design-taste 设计系统）+ GitHub Actions 每周同步与 Pages 部署。

**Tech Stack:** Python 3 (PyYAML, unittest), 原生 ES modules JS, Node 26 (逻辑测试), design-taste-frontend kit, GitHub Actions + Pages。

**规格:** `docs/superpowers/specs/2026-12-01-hpc-deadlines-design.md`（含已核实的期刊中科院 2025 分区表）。
**taste 技能目录:** `/Users/allan/.agents/skills/design-taste-frontend`（下文记 `$TASTE`）。

---

### Task 1: 名单数据 venues.yml + 名单测试

**Files:**
- Create: `data/venues.yml`
- Create: `tests/test_build.py`（先写名单与分区测试）
- Create: `.gitignore`

- [ ] **Step 1: 写 failing 测试** `tests/test_build.py`：

```python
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


if __name__ == "__main__":
    unittest.main()
```

- [ ] **Step 2: 跑测试确认失败** — `python3 -m unittest tests.test_build -v`，预期 FAIL（build 模块/venues.yml 不存在）。

- [ ] **Step 3: 写 `data/venues.yml`**（完整内容，★=star: true，分区数据来自规格第 2 节已核实表）：

```yaml
# 名单来源：钉钉文档《HPC小组新人landing》
# star: 组内重点关注（文档中的 ★）
# 会议 deadline 数据来自 ccfddl/ccf-deadlines（MIT），upstream 指向上游文件路径
conferences:
  - {id: sc, title: SC, ccf: A, star: true, upstream: conference/DS/sc.yml}
  - {id: ppopp, title: PPoPP, ccf: A, star: true, upstream: conference/DS/ppopp.yml}
  - {id: spaa, title: SPAA, ccf: B, star: false, upstream: conference/DS/spaa.yml}
  - {id: pact, title: PACT, ccf: B, star: false, upstream: conference/DS/pact.yml}
  - {id: icpp, title: ICPP, ccf: B, star: true, upstream: conference/DS/icpp.yml}
  - {id: ics, title: ICS, ccf: B, star: true, upstream: conference/DS/ics.yml}
  - {id: ipdps, title: IPDPS, ccf: B, star: true, upstream: conference/DS/ipdps.yml}
  - {id: europar, title: Euro-Par, ccf: B, star: false, upstream: conference/DS/europar.yml}
  - {id: hpcc, title: HPCC, ccf: C, star: true, upstream: conference/DS/hpcc.yml}
  - {id: ispa, title: ISPA, ccf: C, star: false, upstream: conference/DS/ispa.yml}
  - {id: ica3pp, title: ICA3PP, ccf: C, star: true, upstream: conference/DS/ica3pp.yml}

# 期刊：滚动投稿无固定截稿日。cas2025 = 中科院期刊分区表 2025 年 3 月升级版（大类），已逐刊核实
journals:
  - id: tpds
    title: TPDS
    description: IEEE Transactions on Parallel and Distributed Systems
    ccf: A
    star: true
    cas2025: {category: 计算机科学, zone: 2, top: true}
    if: 5.9
    publisher: IEEE
    link: https://www.computer.org/csdl/journal/td
  - id: taco
    title: TACO
    description: ACM Transactions on Architecture and Code Optimization
    ccf: A
    star: false
    cas2025: {category: 计算机科学, zone: 3, top: false}
    if: 2.9
    publisher: ACM
    link: https://dl.acm.org/journal/taco
  - id: jpdc
    title: JPDC
    description: Journal of Parallel and Distributed Computing
    ccf: B
    star: true
    cas2025: {category: 计算机科学, zone: 3, top: false}
    if: 3.4
    publisher: Elsevier
    link: https://www.sciencedirect.com/journal/journal-of-parallel-and-distributed-computing
  - id: parco
    title: Parallel Computing
    description: Parallel Computing
    ccf: B
    star: false
    cas2025: {category: 计算机科学, zone: 3, top: false}
    if: 1.1
    publisher: Elsevier
    link: https://www.sciencedirect.com/journal/parallel-computing
  - id: thpc
    title: THPC
    description: CCF Transactions on High Performance Computing
    ccf: C
    star: true
    cas2025: {category: 计算机科学, zone: 4, top: false}
    if: 1.4
    publisher: Springer
    link: https://link.springer.com/journal/42514
```

- [ ] **Step 4: 写 `scripts/build.py` 的最小骨架**（仅 `load_yaml`，让名单测试通过；完整 build 在 Task 3）：

```python
#!/usr/bin/env python3
"""Build site/data.json from venues.yml + upstream YAML + local overrides."""
import pathlib

import yaml

ROOT = pathlib.Path(__file__).resolve().parent.parent


def load_yaml(path):
    return yaml.safe_load(pathlib.Path(path).read_text())
```

- [ ] **Step 5: 写 `.gitignore`**：

```
__pycache__/
*.pyc
.taste-skill/chrome*
.taste-skill/*history*.json
shots/
.DS_Store
```

- [ ] **Step 6: 跑测试确认通过** — `python3 -m unittest tests.test_build -v`，预期 2 个测试 PASS。
- [ ] **Step 7: Commit** — `git add data/venues.yml scripts/build.py tests/test_build.py .gitignore && git commit -m "feat: venue roster with verified CAS 2025 zones"`

---

### Task 2: sync.py 上游同步

**Files:**
- Create: `scripts/sync.py`
- Modify: `tests/test_build.py`（追加 sync 测试类）

- [ ] **Step 1: 追加 failing 测试**（测 URL 构造与 YAML 校验，不测真实网络）：

```python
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
```

- [ ] **Step 2: 跑测试确认失败** — `python3 -m unittest tests.test_build.TestSync -v`，预期 FAIL（sync 不存在）。

- [ ] **Step 3: 写 `scripts/sync.py`**：

```python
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
```

- [ ] **Step 4: 跑测试确认通过** — `python3 -m unittest tests.test_build -v`，预期全 PASS。
- [ ] **Step 5: Commit** — `git add scripts/sync.py tests/test_build.py && git commit -m "feat: upstream sync script"`

---

### Task 3: build.py 合并/校验/时区

**Files:**
- Modify: `scripts/build.py`（完整实现）
- Modify: `tests/test_build.py`（追加时区/合并/构建测试）

- [ ] **Step 1: 追加 failing 测试**：

```python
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
```

- [ ] **Step 2: 跑测试确认失败** — `python3 -m unittest tests.test_build -v`，预期新增测试 FAIL（parse_deadline/merge_editions/build 未定义；TestBuildOutput skip）。

- [ ] **Step 3: 完整实现 `scripts/build.py`**（替换骨架）：

```python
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
        })
    data = {
        "generated_at": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"),
        "upstream": meta,
        "conferences": conferences,
        "journals": venues["journals"],
    }
    out = root / "site/data.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(data, ensure_ascii=False, indent=2))
    return data


if __name__ == "__main__":
    data = build()
    print(f"built {len(data['conferences'])} conferences, {len(data['journals'])} journals -> site/data.json")
```

- [ ] **Step 4: 跑测试** — `python3 -m unittest tests.test_build -v`，预期时区/合并 PASS，TestBuildOutput skip（上游未拉）。
- [ ] **Step 5: Commit** — `git add scripts/build.py tests/test_build.py && git commit -m "feat: build pipeline with override merge and timezone validation"`

---

### Task 4: 首次真实同步 + 构建

**Files:**
- Create: `data/upstream/*.yml`（11 个 + `_meta.json`，脚本生成）
- Create: `site/data.json`（脚本生成）
- Create: `data/overrides/.gitkeep`

- [ ] **Step 1: 真实同步** — `python3 scripts/sync.py`，预期 11 行 `ok <id>`，退出码 0。
- [ ] **Step 2: 构建** — `python3 scripts/build.py`，预期 `built 11 conferences, 5 journals`。
- [ ] **Step 3: 全量测试** — `python3 -m unittest tests.test_build -v`，预期全 PASS（含 TestBuildOutput，ICS'27 全文 2026-12-07 在数据中）。
- [ ] **Step 4: 抽查数据** — `python3 -c "import json; d=json.load(open('site/data.json')); print([c['id'] for c in d['conferences']]); print(d['upstream'])"`，确认 11 个 id 与上游 commit。
- [ ] **Step 5: Commit** — `mkdir -p data/overrides && touch data/overrides/.gitkeep && git add data/upstream data/overrides site/data.json && git commit -m "data: initial upstream sync (11 conferences)"`

---

### Task 5: 前端纯逻辑 logic.js + Node 测试

**Files:**
- Create: `site/logic.js`（ES module，浏览器与 Node 共用）
- Create: `tests/test_logic.mjs`

- [ ] **Step 1: 写 failing 测试** `tests/test_logic.mjs`：

```js
import assert from "node:assert/strict";
import { tzOffsetMinutes, deadlineToUTC, beijingString, nextDeadline, filterConfs, buildICS } from "../site/logic.js";

// 时区换算：AoE 截止 = 北京次日 19:59
const d = deadlineToUTC("2026-12-07 23:59:59", "AoE");
assert.equal(d.toISOString(), "2026-12-08T11:59:59.000Z");
assert.equal(beijingString(d), "2026-12-08 19:59");
assert.equal(deadlineToUTC("2026-12-07 23:59:59", "UTC+8").toISOString(), "2026-12-07T15:59:59.000Z");
assert.throws(() => tzOffsetMinutes("Mars/Olympus"));

const conf = {
  id: "ics", title: "ICS", description: "International Conference on Supercomputing", ccf: "B", star: true,
  editions: [{
    year: 2027, id: "ics27", link: "https://example.org", timezone: "AoE", date: "June 5-8, 2027", place: "Atlanta, USA",
    timeline: [{ abstract_deadline: "2026-12-01 23:59:59", deadline: "2026-12-07 23:59:59" }],
  }],
};
const now = new Date("2026-12-01T04:00:00Z");
const nx = nextDeadline(conf, now);
assert.equal(nx.event.key, "abstract_deadline");
assert.equal(nx.edition.id, "ics27");
assert.equal(nextDeadline(conf, new Date("2026-12-02T04:00:00Z")).event.key, "deadline");

const past = { ...conf, id: "x", title: "X", star: false, ccf: "C", editions: [{ year: 2020, id: "x20", timezone: "AoE", timeline: [{ deadline: "2020-01-01 23:59:59" }] }] };
assert.equal(filterConfs([conf, past], {}, now).length, 1);
assert.equal(filterConfs([conf, past], { showExpired: true }, now).length, 2);
assert.equal(filterConfs([conf, past], { starOnly: true }, now).length, 1);
assert.equal(filterConfs([conf, past], { ccf: "A" }, now).length, 0);
assert.equal(filterConfs([conf, past], { query: "supercomputing" }, now).length, 1);

const ics = buildICS([conf], now);
assert.ok(ics.includes("BEGIN:VCALENDAR"));
assert.ok(ics.includes("DTSTART:20261202T115959Z")); // 摘要 12-01 AoE
assert.ok(ics.includes("DTSTART:20261208T115959Z")); // 全文 12-07 AoE
assert.ok(ics.includes("SUMMARY:ICS '27 摘要截稿"));
assert.ok(!ics.includes("X '20")); // 已过期不进日历

console.log("LOGIC-OK");
```

- [ ] **Step 2: 跑测试确认失败** — `node tests/test_logic.mjs`，预期 ERR_MODULE_NOT_FOUND。

- [ ] **Step 3: 写 `site/logic.js`**：

```js
// 纯逻辑：时区换算、截稿筛选、iCal 生成。浏览器与 Node 测试共用。
export function tzOffsetMinutes(tz) {
  if (tz === "AoE") return -720;
  const m = /^UTC([+-])(\d{1,2})(?::(\d{2}))?$/.exec(tz);
  if (!m) throw new Error("unknown timezone: " + tz);
  const sign = m[1] === "+" ? 1 : -1;
  return sign * (parseInt(m[2], 10) * 60 + (m[3] ? parseInt(m[3], 10) : 0));
}

export function deadlineToUTC(s, tz) {
  const [d, t] = s.trim().split(/\s+/);
  const [Y, M, D] = d.split("-").map(Number);
  const [h, m, sec] = t.split(":").map(Number);
  return new Date(Date.UTC(Y, M - 1, D, h, m, sec) - tzOffsetMinutes(tz) * 60000);
}

export function beijingString(date) {
  const b = new Date(date.getTime() + 8 * 3600000);
  const p = (n) => String(n).padStart(2, "0");
  return `${b.getUTCFullYear()}-${p(b.getUTCMonth() + 1)}-${p(b.getUTCDate())} ${p(b.getUTCHours())}:${p(b.getUTCMinutes())}`;
}

export const EVENT_LABELS = {
  abstract_deadline: "摘要截稿",
  deadline: "全文截稿",
  rebuttal_deadline: "Rebuttal 截止",
  decision_deadline: "录用通知",
};

export function editionEvents(edition) {
  const events = [];
  for (const t of edition.timeline || []) {
    for (const key of ["abstract_deadline", "deadline", "rebuttal_deadline", "decision_deadline"]) {
      if (t[key]) {
        events.push({ key, label: EVENT_LABELS[key], comment: t.comment || "", raw: t[key], date: deadlineToUTC(t[key], edition.timezone || "AoE") });
      }
    }
  }
  return events.sort((a, b) => a.date - b.date);
}

// 最近一个未来投稿相关截稿（摘要/全文/rebuttal；录用通知不算）
export function nextDeadline(conf, now = new Date()) {
  let best = null;
  for (const ed of conf.editions) {
    for (const ev of editionEvents(ed)) {
      if (ev.key === "decision_deadline") continue;
      if (ev.date > now && (!best || ev.date < best.event.date)) best = { edition: ed, event: ev };
    }
  }
  return best;
}

export function filterConfs(confs, { ccf = "all", starOnly = false, query = "", showExpired = false } = {}, now = new Date()) {
  const q = query.trim().toLowerCase();
  return confs
    .map((c) => ({ conf: c, next: nextDeadline(c, now) }))
    .filter(({ conf, next }) => {
      if (ccf !== "all" && conf.ccf !== ccf) return false;
      if (starOnly && !conf.star) return false;
      if (q && !(conf.title.toLowerCase().includes(q) || conf.description.toLowerCase().includes(q))) return false;
      if (!showExpired && !next) return false;
      return true;
    })
    .sort((a, b) => {
      if (a.next && b.next) return a.next.event.date - b.next.event.date;
      if (a.next) return -1;
      if (b.next) return 1;
      return a.conf.title.localeCompare(b.conf.title);
    });
}

const icsEsc = (s) => String(s).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");

export function buildICS(confs, now = new Date()) {
  const stamp = (d) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//hpc-deadlines//HPC Group//CN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", "X-WR-CALNAME:HPC 小组投稿日历"];
  for (const conf of confs) {
    for (const ed of conf.editions) {
      for (const ev of editionEvents(ed)) {
        if (ev.date <= now || ev.key === "decision_deadline") continue;
        lines.push(
          "BEGIN:VEVENT",
          `UID:${conf.id}-${ed.id}-${ev.key}-${ev.raw.replace(/\s/g, "")}@hpc-deadlines`,
          `DTSTAMP:${stamp(now)}`,
          `DTSTART:${stamp(ev.date)}`,
          `DTEND:${stamp(new Date(ev.date.getTime() + 3600000))}`,
          `SUMMARY:${icsEsc(`${conf.title} '${String(ed.year).slice(2)} ${ev.label}${ev.comment ? "（" + ev.comment + "）" : ""}`)}`,
          `DESCRIPTION:${icsEsc(`AoE ${ev.raw} / 北京时间 ${beijingString(ev.date)}\n${conf.description}`)}`,
          `URL:${ed.link}`,
          "END:VEVENT"
        );
      }
    }
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}
```

- [ ] **Step 4: 跑测试确认通过** — `node tests/test_logic.mjs`，预期输出 `LOGIC-OK`。
- [ ] **Step 5: Commit** — `git add site/logic.js tests/test_logic.mjs && git commit -m "feat: frontend pure logic (timezone, filters, iCal) with node tests"`

---

### Task 6: 前端页面 + design-taste 设计系统

**Files:**
- Create: `site/index.html`, `site/app.js`, `site/style.css`
- Create: `site/assets/`（复制 taste kit）
- Create: `.taste-skill/waivers.json`（如需）

**页面类型:** software / site-kind software，radius sharp。kind 声明：`<html lang="zh-CN" data-type="software" data-radius="sharp">` + `<meta name="page-type" content="software">` + `<meta name="site-kind" content="software">`。

- [ ] **Step 1: 复制 kit 并 arm gate**：

```bash
cp -R /Users/allan/.agents/skills/design-taste-frontend/assets site/assets
node /Users/allan/.agents/skills/design-taste-frontend/scripts/gate.mjs --start site/index.html --kind software --category "conference deadline tracker for an HPC research group" --primary "查看截稿倒计时"
```

（index.html 尚不存在时 gate 报 SETUP，正常。）

- [ ] **Step 2: deal 设计变量**（按 taste 技能第 4 节，取第一个输出；violet 重 deal）：

```bash
node /Users/allan/.agents/skills/design-taste-frontend/assets/layout/deal.mjs --type software --has ui --history .taste-skill/layout-history.json
node /Users/allan/.agents/skills/design-taste-frontend/scripts/start.mjs deal --page software --trade "academic research tools" --history .taste-skill/history.json
node /Users/allan/.agents/skills/design-taste-frontend/scripts/start.mjs css --page software --palette <deal出的id> --type <deal出的id> --radius sharp --history .taste-skill/history.json
node /Users/allan/.agents/skills/design-taste-frontend/scripts/moments.mjs pick --page software --count 1 --fits statement --history .taste-skill/history.json
```

把 deal 结果（palette、hero、nav/footer/close/rhythm/buttons/mark）记入 index.html 顶部注释与 `:root` tokens。

- [ ] **Step 3: 写 `site/index.html`** — 结构（class 用 kit 体系，hero 用 deal 出的 hero-<id> 模板只取 section 部分）：

```
head: charset/viewport、title「HPC Deadlines · 小组投稿日历」、description、og、theme-color、
      link site/assets/system.css + style.css
body:
  skip link
  nav（deal 出的样式）: wordmark「HPC Deadlines」；页签按钮 会议/期刊（role=tablist）；GitHub 链接
  main:
    section.hero[data-enter]（deal 出的 hero）:
      h1「HPC 小组投稿日历」
      硬事实行 #hero-fact:「距最近截稿：ICS '27 摘要截稿 · 还剩 N 天」（app.js 填充）
      说明: 11 个会议 · 5 个期刊 · 数据每周自动同步自 ccf-deadlines
    section#conferences（会议页签面板）:
      筛选条: CCF chips（全部/A/B/C）、★ 重点开关、搜索框、显示已截稿开关、导出日历按钮
      #conf-grid 卡片网格（app.js 渲染）
    section#journals（期刊页签面板，hidden）:
      #journal-grid（app.js 渲染）
      口径说明:「中科院期刊分区表 2025 年 3 月升级版（大类）」
    section（deal 出的 moment，statement 型，一句话：组内投稿纪律相关朴素陈述）
  footer（deal 出的样式）: 数据来源 ccf-deadlines（MIT）· 分区数据口径 · 钉钉文档出处 · 同步时间 #sync-time
  script type=module src=app.js
```

- [ ] **Step 4: 写 `site/app.js`** — 行为规格（import logic.js）：

```
state = { data, tab:'confs', ccf:'all', starOnly:false, query:'', showExpired:false }
init(): fetch data.json → 渲染页头事实/同步时间 → 渲染会议卡片/期刊卡片 → 绑定筛选/页签/导出 → setInterval(tick, 1000)

会议卡片（每会议一张，filterConfs 排序）:
  article.conf-card:
    header: CCF 徽章（ccf-a/b/c 分色）、★（若 star）、h3 简称+'年份（next.edition）、官网链接
    p.conf-desc 全称
    .countdown[data-iso]: 距 next.event 的 天/时/分/秒（tick 每秒更新；过期显示「已截稿」）
    ul.deadlines: next.edition 的每个 event（摘要/全文/rebuttal，含 comment）:
      标签 + AoE 原始时间 + 北京时间（beijingString）
    p.conf-meta: 会议日期 · 地点
    button.expand「历届」→ 展开其余届次（已过期灰显，同样双时区）
    无未来截稿时: 「本届已截稿」+ 数据中最近一届信息

期刊卡片:
  article.journal-card: CCF 徽章、★、h3 简称、全称、
    .cas-badge「中科院 2025 · 计算机科学 N区」+ Top 标记（若 top）、
    IF · 出版商、官网链接、「滚动投稿，无固定截稿日」

页签: role=tab/tabpanel，aria-selected，切换 hidden；键盘左右箭头切换
筛选: chips 单选 ccf；star/showExpired 为 aria-pressed 按钮；search input 事件 → 重渲染
导出日历: buildICS(state.data.conferences) → Blob(text/calendar) → a.download='hpc-deadlines.ics'
hero 事实: 全局 nextDeadline 最小者 → 「距最近截稿：<会议> '<届> <标签> · 还剩 N 天」；无未来截稿则显示会议数
tick(): 更新所有 .countdown（用 data-iso），reduced-motion 时只更新天数文本
```

- [ ] **Step 5: 写 `site/style.css`** — 页面层样式（tokens 来自 kit deal 输出）：

```
.conf-grid / .journal-grid: display grid; repeat(auto-fill, minmax(340px, 1fr)); gap 用 kit spacing
.conf-card / .journal-card: kit 卡片风格；hover 上浮 2px（kit motion 层）
.badge.ccf-a/b/c: 语义色（A 红 / B 琥珀 / C 青），小圆角 sharp
.countdown: 大号等宽数字；.cd-unit 小字
.deadlines time.bj: 次级颜色
.conf-card.expired: 降饱和
筛选条: flex wrap；chips 用 kit 按钮体系（tonal/solid 按 deal）
390px: 单列，按钮全宽；页签保持可点（≥44px）
```

- [ ] **Step 6: 本地预览验证** — `python3 -m http.server 8765 --directory site`（后台），浏览器打开 `http://localhost:8765/`：
  - 11 会议卡片 + 5 期刊卡片齐全，★ 正确；
  - ICS '27 全文显示 AoE 2026-12-07 23:59 / 北京 2026-12-08 19:59，倒计时约 6 天；
  - 筛选/搜索/页签/历届展开/导出日历可用；
  - 期刊分区与规格表一致。
- [ ] **Step 7: Commit** — `git add site/index.html site/app.js site/style.css site/assets .taste-skill && git commit -m "feat: tracker frontend with design-taste system"`

---

### Task 7: taste 检查与 gate

**Files:**
- Modify: `site/*`（按检查修复）
- Create: `.taste-skill/waivers.json`（工具站密度冲突项，逐条理由）

- [ ] **Step 1: 跑检查**（前台、逐个、10 分钟超时，profile 用 `.taste-skill/chrome-check`）：

```bash
node /Users/allan/.agents/skills/design-taste-frontend/scripts/copy-lint.mjs site/index.html --kind software
node /Users/allan/.agents/skills/design-taste-frontend/scripts/consistency.mjs site/index.html --widths 1440,1024,820,768,390 --rhythm-widths 1440,820,768,390 --profile .taste-skill/chrome-check --page software --category "conference deadline tracker for an HPC research group" --primary "查看截稿倒计时"
node /Users/allan/.agents/skills/design-taste-frontend/assets/layout/check.mjs --url site/index.html --profile .taste-skill/chrome-check --sizes 1440x900,1024x768,820x1180,768x1024,390x844 --shots shots/layout
node /Users/allan/.agents/skills/design-taste-frontend/scripts/shoot.mjs --url site/index.html --w 1440 --out shots/1440.png --profile .taste-skill/chrome-check
node /Users/allan/.agents/skills/design-taste-frontend/scripts/perf.mjs site/index.html --profile .taste-skill/chrome-check
```

再 shoot 1024 / 820x1180 / 768x1024 / 390。

- [ ] **Step 2: 修 FAIL** — 文案 FAIL 必修；布局 FAIL 必修；与数据密集工具站本质冲突的项（如 section-height/one-screen 对卡片网格）在 `.taste-skill/waivers.json` 逐条 waive 写明理由，不改 kit、不骗检查。
- [ ] **Step 3: 人工读截图** — 每张截图对照 taste 检查清单过目（无倾斜/裁切/重叠，hero 完整，移动端单列）。
- [ ] **Step 4: gate** — `node /Users/allan/.agents/skills/design-taste-frontend/scripts/gate.mjs site/index.html`，修到 `GATE: PASS` 或 `GATE: OPEN`（≤3 轮）。
- [ ] **Step 5: Commit** — `git add site .taste-skill/waivers.json && git commit -m "fix: pass taste checks (waivers documented)"`

---

### Task 8: GitHub Actions + 建仓 + Pages 部署

**Files:**
- Create: `.github/workflows/sync.yml`, `.github/workflows/deploy.yml`
- Create: `README.md`, `LICENSE`

- [ ] **Step 1: 写 `sync.yml`**：

```yaml
name: Sync upstream deadlines
on:
  schedule:
    - cron: "0 0 * * 1"   # 周一 00:00 UTC = 08:00 北京
  workflow_dispatch:
permissions:
  contents: write
jobs:
  sync:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with:
          python-version: "3.12"
      - run: pip install pyyaml
      - run: python scripts/sync.py
      - run: python scripts/build.py
      - run: python -m unittest discover -s tests -v
      - name: Commit and push if changed
        run: |
          git config user.name "github-actions[bot]"
          git config user.email "github-actions[bot]@users.noreply.github.com"
          git add data/upstream site/data.json
          git diff --cached --quiet || git commit -m "chore: sync upstream deadlines"
          git push
```

- [ ] **Step 2: 写 `deploy.yml`**：

```yaml
name: Deploy to GitHub Pages
on:
  push:
    branches: [main]
  workflow_dispatch:
permissions:
  contents: read
  pages: write
  id-token: write
concurrency:
  group: pages
  cancel-in-progress: true
jobs:
  deploy:
    runs-on: ubuntu-latest
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with:
          python-version: "3.12"
      - run: pip install pyyaml
      - run: python scripts/build.py
      - run: python -m unittest discover -s tests -v
      - uses: actions/configure-pages@v5
        with:
          enablement: true
      - uses: actions/upload-pages-artifact@v3
        with:
          path: site
      - id: deployment
        uses: actions/deploy-pages@v4
```

- [ ] **Step 3: 写 `LICENSE`（MIT，版权行 Copyright (c) 2026 AllanCaoHang-cs）与 `README.md`**（中文维护说明：站点地址、数据流、如何加刊物/写 overrides、手动同步 `python3 scripts/sync.py && python3 scripts/build.py`、本地预览、上游 MIT attribution）。
- [ ] **Step 4: 本地全量测试** — `python3 -m unittest discover -s tests -v && node tests/test_logic.mjs`，预期全绿。
- [ ] **Step 5: 建仓推送**：

```bash
gh repo create AllanCaoHang-cs/hpc-deadlines --public --source . --remote origin --push
```

- [ ] **Step 6: 等 deploy 跑完** — `gh run list --repo AllanCaoHang-cs/hpc-deadlines --limit 3`，deploy workflow 成功。
- [ ] **Step 7: Commit workflows 等**（若 Step 5 前未提交）— 确保 `.github/ README.md LICENSE` 已提交推送。

---

### Task 9: 端到端验收

- [ ] **Step 1: 线上可访问** — `curl -sI https://allancaohang-cs.github.io/hpc-deadlines/ | head -1`，预期 200。
- [ ] **Step 2: 线上数据正确** — `curl -s https://allancaohang-cs.github.io/hpc-deadlines/data.json | python3 -c "import json,sys; d=json.load(sys.stdin); print(len(d['conferences']), len(d['journals']))"`，预期 `11 5`。
- [ ] **Step 3: 手动触发 sync 验证管线** — `gh workflow run sync.yml --repo AllanCaoHang-cs/hpc-deadlines`，`gh run watch` 成功；若产生数据 commit，确认 deploy 随之成功。
- [ ] **Step 4: 浏览器线上复核** — 打开线上地址，确认倒计时/双时区/期刊分区/筛选与本地一致。
- [ ] **Step 5: 最终汇报** — 站点地址、功能清单、数据更新机制、验收结果、taste gate 状态与 waiver 说明。