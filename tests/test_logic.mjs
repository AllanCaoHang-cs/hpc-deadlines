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
assert.equal(nextDeadline(conf, new Date("2026-12-02T12:00:00Z")).event.key, "deadline"); // 摘要已于 11:59:59Z 截止

const past = { ...conf, id: "x", title: "X", description: "Past Conference", star: false, ccf: "C", editions: [{ year: 2020, id: "x20", timezone: "AoE", timeline: [{ deadline: "2020-01-01 23:59:59" }] }] };
assert.equal(filterConfs([conf, past], {}, now).length, 2); // 默认全部显示
assert.equal(filterConfs([conf, past], { upcomingOnly: true }, now).length, 1);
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