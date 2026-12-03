import assert from "node:assert/strict";
import { tzOffsetMinutes, deadlineToUTC, beijingString, nextDeadline, filterConfs, latestEdition, buildICS, urgency, parseConfStart, confPhase, estimateNext, buildICSForConf, fmtConfDateCN, timelinePoints } from "../site/logic.js";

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
assert.equal(filterConfs([conf, past], { ccf: ["B", "C"] }, now).length, 2); // 多选
assert.equal(filterConfs([conf, past], { ccf: ["A", "C"] }, now).length, 1);
assert.equal(filterConfs([conf, past], { ccf: [] }, now).length, 2); // 空 = 全部
assert.equal(filterConfs([conf, past], { query: "supercomputing" }, now).length, 1);

const ics = buildICS([conf], now);
assert.ok(ics.includes("BEGIN:VCALENDAR"));
assert.ok(ics.includes("DTSTART:20261202T115959Z")); // 摘要 12-01 AoE
assert.ok(ics.includes("DTSTART:20261208T115959Z")); // 全文 12-07 AoE
assert.ok(ics.replace(/\r\n /g, "").includes("SUMMARY:ICS '27 摘要截稿"));
assert.ok(ics.includes("BEGIN:VALARM") && ics.includes("TRIGGER:-P1D"));
assert.ok(!ics.includes("X '20")); // 已过期不进日历
for (const line of ics.split("\r\n")) {
  assert.ok(Buffer.byteLength(line, "utf8") <= 75, `ICS line over 75 octets: ${line}`);
}

// 紧迫度分级
assert.equal(urgency(2 * 86400000), "urgent");
assert.equal(urgency(5 * 86400000), "warning");
assert.equal(urgency(20 * 86400000), "attention");
assert.equal(urgency(60 * 86400000), "normal");
assert.equal(urgency(0), "done");

// 会议日期解析
assert.equal(parseConfStart("June 5-8, 2027").toISOString(), "2027-06-05T00:00:00.000Z");
assert.equal(parseConfStart("Mar 20-24, 2027").toISOString(), "2027-03-20T00:00:00.000Z");
assert.equal(parseConfStart("June 5 - June 11, 2027").toISOString(), "2027-06-05T00:00:00.000Z");
assert.equal(parseConfStart("TBD"), null);

// 阶段状态
assert.equal(confPhase(conf, new Date("2026-12-01T04:00:00Z")).label, "待提交");
assert.equal(confPhase(conf, new Date("2026-12-09T00:00:00Z")).label, "待开会"); // 全文已过，开会未到
const reb = { id: "ipdps", title: "IPDPS", description: "x", ccf: "B", star: true, editions: [{ year: 2027, id: "ipdps27", timezone: "AoE", date: "June 1-5, 2027", timeline: [{ deadline: "2026-10-08 23:59:59", rebuttal_deadline: "2026-12-03 23:59:59", decision_deadline: "2027-02-02 23:59:59" }] }] };
assert.equal(confPhase(reb, new Date("2026-12-01T04:00:00Z")).label, "待 Rebuttal");
assert.equal(confPhase(reb, new Date("2026-12-05T00:00:00Z")).label, "待通知");
const dormant = { id: "sc", title: "SC", description: "x", ccf: "A", star: true, editions: [{ year: 2026, id: "sc26", timezone: "AoE", date: "November 16-20, 2026", timeline: [{ deadline: "2026-04-08 23:59:59" }] }] };
assert.equal(confPhase(dormant, new Date("2026-12-01T04:00:00Z")).label, "待下届公布");

// 预估下届
const est = estimateNext(dormant);
assert.equal(est.year, 2027);
assert.equal(est.sourceYear, 2026);
assert.equal(est.deadline.toISOString(), "2027-04-09T11:59:59.000Z"); // AoE 4-8 23:59 = UTC 4-9 11:59
assert.equal(estimateNext(conf).year, 2028); // 已有 2027 届 → 预估 2028

// 单会议日历
const one = buildICSForConf(conf, now);
assert.ok(one.includes("BEGIN:VCALENDAR") && one.includes("ICS '27"));

// 中文会期
assert.equal(fmtConfDateCN("June 5-8, 2027"), "2027年6月5–8日");
assert.equal(fmtConfDateCN("June 5 - June 11, 2027"), "2027年6月5–11日");
assert.equal(fmtConfDateCN("October 29 - November 2, 2026"), "2026年10月29日–11月2日");
assert.equal(fmtConfDateCN("Mar 20-24, 2027"), "2027年3月20–24日");

// 时间轴节点：含未来确认节点 & 已截稿往届预估
const tlFuture = timelinePoints(conf, now);
assert.equal(tlFuture.points.length, 3); // 摘要、全文、开会
assert.equal(tlFuture.points[0].est, false);
const tlPast = timelinePoints(dormant, new Date("2026-12-01T04:00:00Z"));
assert.equal(tlPast.points.length, 1);
assert.equal(tlPast.points[0].est, true);

// 空届次自选会议容错（无截稿数据时 filterConfs / latestEdition / timelinePoints 不报错）
const emptyEdConf = { id: "cat:1-conferences-C-1", title: "NOCS", description: "NOCS", ccf: "C", star: false, editions: [] };
assert.equal(filterConfs([conf, emptyEdConf], {}, now).length, 2);
assert.equal(latestEdition(emptyEdConf).id, emptyEdConf.id);
assert.equal(timelinePoints(emptyEdConf, now).points.length, 0);

console.log("LOGIC-OK");