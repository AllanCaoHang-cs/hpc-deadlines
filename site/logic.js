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
  const latestDate = (c) => Math.max(...c.editions.flatMap((ed) => editionEvents(ed).map((ev) => ev.date.getTime())));
  return confs
    .map((c) => ({ conf: c, next: nextDeadline(c, now) }))
    .filter(({ conf, next }) => {
      if (ccf !== "all" && conf.ccf !== ccf) return false;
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
  return conf.editions.reduce((a, b) => (b.year > a.year ? b : a), conf.editions[0]);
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