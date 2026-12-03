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

export function filterConfs(confs, { ccf = "all", starOnly = false, query = "", upcomingOnly = false } = {}, now = new Date()) {
  const q = query.trim().toLowerCase();
  const ranks = Array.isArray(ccf) ? ccf : ccf && ccf !== "all" ? [ccf] : [];
  const latestDate = (c) => {
    const times = c.editions.flatMap((ed) => editionEvents(ed).map((ev) => ev.date.getTime()));
    return times.length ? Math.max(...times) : 0;
  };
  return confs
    .map((c) => ({ conf: c, next: nextDeadline(c, now) }))
    .filter(({ conf, next }) => {
      if (ranks.length && !ranks.includes(conf.ccf)) return false;
      if (starOnly && !conf.star) return false;
      if (q && !(conf.title.toLowerCase().includes(q) || conf.description.toLowerCase().includes(q))) return false;
      if (upcomingOnly && !next) return false;
      return true;
    })
    .sort((a, b) => {
      if (a.next && b.next) return a.next.event.date - b.next.event.date;
      if (a.next) return -1;
      if (b.next) return 1;
      return latestDate(b.conf) - latestDate(a.conf); // 已截稿：最近一届在前
    });
}

// 数据中最新一届（无未来截稿时卡片展示用）
export function latestEdition(conf) {
  if (!conf.editions || !conf.editions.length) return { year: 2026, id: conf.id, link: conf.link || "", timezone: "AoE", date: "", place: "", timeline: [] };
  return conf.editions.reduce((a, b) => (b.year > a.year ? b : a), conf.editions[0]);
}

const icsEsc = (s) => String(s).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");

export function foldICSLine(line, limit = 75) {
  const enc = new TextEncoder();
  if (enc.encode(line).length <= limit) return line;
  const out = [];
  let cur = "", bytes = 0;
  for (const ch of line) {
    const w = enc.encode(ch).length;
    if (bytes + w > limit && cur) {
      out.push(cur);
      cur = " " + ch;
      bytes = 1 + w;
    } else {
      cur += ch;
      bytes += w;
    }
  }
  if (cur) out.push(cur);
  return out.join("\r\n");
}

export function buildICS(confs, now = new Date()) {
  const stamp = (d) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//hpc-deadlines//HPC Group//CN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", "X-WR-CALNAME:HPC 小组投稿日历"];
  for (const conf of confs) {
    for (const ed of conf.editions) {
      for (const ev of editionEvents(ed)) {
        if (ev.date <= now || ev.key === "decision_deadline") continue;
        const sum = `${conf.title} '${String(ed.year).slice(2)} ${ev.label}${ev.comment ? "（" + ev.comment + "）" : ""}`;
        lines.push(
          "BEGIN:VEVENT",
          `UID:${conf.id}-${ed.id}-${ev.key}-${ev.raw.replace(/\s/g, "")}@hpc-deadlines`,
          `DTSTAMP:${stamp(now)}`,
          `DTSTART:${stamp(ev.date)}`,
          `DTEND:${stamp(new Date(ev.date.getTime() + 3600000))}`,
          `SUMMARY:${icsEsc(sum)}`,
          `DESCRIPTION:${icsEsc(`AoE ${ev.raw} / 北京时间 ${beijingString(ev.date)}\n${conf.description}`)}`,
          ...(ed.link ? [`URL:${ed.link}`] : []),
          "BEGIN:VALARM",
          "ACTION:DISPLAY",
          `DESCRIPTION:${icsEsc(`${sum}（明日截止）`)}`,
          "TRIGGER:-P1D",
          "END:VALARM",
          "END:VEVENT"
        );
      }
    }
  }
  lines.push("END:VCALENDAR");
  return lines.map((l) => foldICSLine(l)).join("\r\n");
}

// 倒计时紧迫度分级（参考 ccf-deadlines：<3 紧急 / <7 警告 / <30 关注）
export function urgency(ms) {
  if (ms <= 0) return "done";
  const d = ms / 86400000;
  if (d < 3) return "urgent";
  if (d < 7) return "warning";
  if (d < 30) return "attention";
  return "normal";
}

const MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
// 解析会议开始日期，如 "June 5-8, 2027" / "Mar 20-24, 2027" / "June 5 - June 11, 2027"
export function parseConfStart(dateStr) {
  const m = /([A-Za-z]{3,})\s+(\d{1,2})/.exec(dateStr || "");
  const y = /(\d{4})/.exec(dateStr || "");
  if (!m || !y) return null;
  const mon = MONTHS[m[1].toLowerCase().slice(0, 3)];
  if (mon === undefined) return null;
  return new Date(Date.UTC(+y[1], mon, +m[2]));
}

// 英文会期 → 中文写法，如 "June 5-8, 2027" → "2027年6月5–8日"
export function fmtConfDateCN(s) {
  if (!s) return "";
  const y = /(\d{4})/.exec(s);
  const pairs = [...s.matchAll(/([A-Za-z]{3,})\s+(\d{1,2})/g)];
  if (!y || !pairs.length) return s;
  const m1 = MONTHS[pairs[0][1].toLowerCase().slice(0, 3)];
  if (m1 === undefined) return s;
  const d1 = +pairs[0][2];
  const year = +y[1];
  const rangeM = /([A-Za-z]{3,})\s+(\d{1,2})\s*[-–]\s*(\d{1,2})/.exec(s);
  if (rangeM) return `${year}年${m1 + 1}月${d1}–${+rangeM[3]}日`;
  if (pairs.length >= 2) {
    const m2 = MONTHS[pairs[1][1].toLowerCase().slice(0, 3)];
    const d2 = +pairs[1][2];
    if (m2 !== undefined) {
      if (m2 === m1) return `${year}年${m1 + 1}月${d1}–${d2}日`;
      return `${year}年${m1 + 1}月${d1}日–${m2 + 1}月${d2}日`;
    }
  }
  return `${year}年${m1 + 1}月${d1}日`;
}

const PHASE_LABEL = {
  abstract_deadline: "待提交", deadline: "待提交",
  rebuttal_deadline: "待 Rebuttal", decision_deadline: "待通知", conference: "待开会",
};
// 会议当前阶段：取最近一个未来节点（含录用通知与开会日期）
export function confPhase(conf, now = new Date()) {
  const pts = [];
  for (const ed of conf.editions) {
    for (const ev of editionEvents(ed)) pts.push({ date: ev.date, key: ev.key, ed, ev });
    const cs = parseConfStart(ed.date);
    if (cs) pts.push({ date: cs, key: "conference", ed, ev: { label: "开会", date: cs, raw: ed.date } });
  }
  const future = pts.filter((p) => p.date > now).sort((a, b) => a.date - b.date);
  if (future.length) {
    const p = future[0];
    return { key: p.key, label: PHASE_LABEL[p.key], point: p };
  }
  return { key: "tbd", label: "待下届公布", point: null };
}

// 按最近一届的截稿月日，预估下届（参考 ccf-deadlines 的 estimated_deadlines）
export function estimateNext(conf) {
  const maxYear = conf.editions.reduce((m, x) => Math.max(m, x.year), 0);
  const nextYear = maxYear + 1;
  const eds = [...conf.editions].sort((a, b) => b.year - a.year);
  const pad = (n) => String(n).padStart(2, "0");
  for (const e of eds) {
    const evs = editionEvents(e);
    const dl = evs.find((ev) => ev.key === "deadline");
    if (!dl) continue;
    const ab = evs.find((ev) => ev.key === "abstract_deadline");
    const proj = (raw) => {
      const [d, t] = raw.split(" ");
      const [, M, D] = d.split("-").map(Number);
      return deadlineToUTC(`${nextYear}-${pad(M)}-${pad(D)} ${t}`, e.timezone || "AoE");
    };
    return { year: nextYear, sourceYear: e.year, abstract: ab ? proj(ab.raw) : null, deadline: proj(dl.raw), timezone: e.timezone || "AoE" };
  }
  return null;
}

export function buildICSForConf(conf, now = new Date()) {
  return buildICS([conf], now);
}

// 未来 12 个月时间轴节点（含已证实未来节点，无未来截稿则补往届预估）
export function timelinePoints(conf, now = new Date()) {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const end = new Date(Date.UTC(now.getUTCFullYear() + 1, now.getUTCMonth(), 1));
  const span = end - start;
  const pct = (d) => Math.max(0, Math.min(100, ((d - start) / span) * 100));
  const shortD = (d) => {
    const bj = beijingString(d);
    return `${Number(bj.slice(5, 7))}/${Number(bj.slice(8, 10))}`;
  };
  const kindMap = {
    abstract_deadline: { kind: "submit", text: "摘要" },
    deadline: { kind: "submit", text: "全文" },
    rebuttal_deadline: { kind: "rebuttal", text: "Rebuttal" },
    decision_deadline: { kind: "notice", text: "通知" },
    conference: { kind: "conf", text: "开会" },
  };

  const pts = [];
  let hasFutureDeadline = false;
  for (const ed of conf.editions) {
    for (const ev of editionEvents(ed)) {
      if (ev.date > now && ev.date < end) {
        if (ev.key !== "decision_deadline") hasFutureDeadline = true;
        const m = kindMap[ev.key];
        pts.push({ date: ev.date, pct: pct(ev.date), kind: m.kind, est: false, label: `${shortD(ev.date)} ${m.text}`, title: `${m.text} ${beijingString(ev.date)}` });
      }
    }
    const cs = parseConfStart(ed.date);
    if (cs && cs > now && cs < end) {
      pts.push({ date: cs, pct: pct(cs), kind: "conf", est: false, label: `${shortD(cs)} 开会`, title: `开会 ${fmtConfDateCN(ed.date)}` });
    }
  }
  if (!hasFutureDeadline) {
    const est = estimateNext(conf);
    if (est) {
      const estYr = `'${String(est.year).slice(2)} `;
      if (est.abstract && est.abstract > now && est.abstract < end) {
        pts.push({ date: est.abstract, pct: pct(est.abstract), kind: "est", est: true, label: `约 ${estYr}${shortD(est.abstract)} 摘要`, title: `往届推算 '${String(est.year).slice(2)} 摘要约 ${beijingString(est.abstract).slice(0, 10)}` });
      }
      if (est.deadline > now && est.deadline < end) {
        pts.push({ date: est.deadline, pct: pct(est.deadline), kind: "est", est: true, label: `约 ${estYr}${shortD(est.deadline)} 全文`, title: `往届推算 '${String(est.year).slice(2)} 全文约 ${beijingString(est.deadline).slice(0, 10)}` });
      }
    }
  }
  pts.sort((a, b) => a.date - b.date);
  return { start, end, nowPct: pct(now), points: pts };
}