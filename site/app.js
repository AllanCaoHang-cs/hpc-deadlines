import { beijingString, editionEvents, nextDeadline, filterConfs, latestEdition, buildICS, urgency, confPhase, estimateNext, buildICSForConf, parseConfStart, fmtConfDateCN, timelinePoints } from "./logic.js";

const state = { data: null, ccf: [], starOnly: false, upcomingOnly: false, favOnly: false, customOnly: false, jCustomOnly: false, query: "", sort: "time", jsort: "rank", confView: "cards" };
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const p2 = (n) => String(n).padStart(2, "0");
const RANK_ORD = { A: 0, B: 1, C: 2 };
const WEBCAL = "webcal://allancaohang-cs.github.io/hpc-deadlines/hpc-deadlines.ics";

// ---------- 主题 ----------
const THEME_KEY = "hpcddl-theme";
let themeMode = "system";
try { themeMode = localStorage.getItem(THEME_KEY) || "system"; } catch (e) {}
function applyTheme() {
  const dark = themeMode === "dark" || (themeMode === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  const tc = document.querySelector('meta[name="theme-color"]');
  if (tc) tc.content = dark ? "#18191b" : "#eff0f1";
  document.querySelectorAll(".theme-btn").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.themeMode === themeMode)));
}
applyTheme();
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { if (themeMode === "system") applyTheme(); });
document.querySelectorAll(".theme-btn").forEach((b) => b.addEventListener("click", () => {
  themeMode = b.dataset.themeMode;
  try { localStorage.setItem(THEME_KEY, themeMode); } catch (e) {}
  applyTheme();
}));

// ---------- 收藏 ----------
const FAV_KEY = "hpcddl-favs";
let favs = new Set();
try { favs = new Set(JSON.parse(localStorage.getItem(FAV_KEY) || "[]")); } catch (e) {}
const isFav = (id) => favs.has(id);
function toggleFav(id) {
  if (favs.has(id)) favs.delete(id); else favs.add(id);
  try { localStorage.setItem(FAV_KEY, JSON.stringify([...favs])); } catch (e) {}
}
function favBtn(id) {
  const on = isFav(id);
  return `<button class="fav-btn${on ? " is-fav" : ""}" type="button" data-fav="${id}" aria-pressed="${on}" aria-label="${on ? "取消收藏" : "收藏"}" title="${on ? "取消收藏" : "收藏"}"><svg viewBox="0 0 24 24" fill="${on ? "currentColor" : "none"}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg></button>`;
}

// ---------- 目录自选跟踪（localStorage + 分享链接） ----------
const CUSTOM_KEY = "hpcddl-custom";
let customSet = new Set();
try { customSet = new Set(JSON.parse(localStorage.getItem(CUSTOM_KEY) || "[]")); } catch (e) {}
let catalog = null;
let catIndex = {};
const catalogByKey = new Map();
function saveCustom() {
  try { localStorage.setItem(CUSTOM_KEY, JSON.stringify([...customSet])); } catch (e) {}
}
function loadCustomFromURL() {
  const track = new URLSearchParams(location.search).get("track");
  if (!track) return false;
  const keys = track.split(",").map((s) => s.trim()).filter((k) => catalogByKey.has(k));
  if (!keys.length) return false;
  keys.forEach((k) => customSet.add(k));
  saveCustom();
  return true;
}
function customEntries(type) {
  const out = [];
  for (const k of customSet) {
    const rec = catalogByKey.get(k);
    if (!rec || rec.type !== type) continue;
    const it = rec.item;
    if (type === "conferences") {
      const idx = catIndex[k];
      out.push({
        id: `cat:${k}`,
        catalogKey: k,
        custom: true,
        title: it.abbr || it.full_name,
        description: it.full_name,
        ccf: rec.rank,
        star: false,
        dblp: it.url || "",
        publisher: it.publisher || "",
        domainName: rec.domainName,
        editions: idx ? idx.editions : [],
        intro: "",
      });
    } else {
      out.push({
        id: `cat:${k}`,
        catalogKey: k,
        custom: true,
        title: it.abbr || it.full_name,
        description: it.full_name,
        ccf: rec.rank,
        star: false,
        cas2025: null,
        if: null,
        publisher: it.publisher || "",
        link: it.url || "",
        domainName: rec.domainName,
        intro: "",
      });
    }
  }
  return out;
}
function allConferences() { return [...(state.data?.conferences || []), ...customEntries("conferences")]; }
function allJournals() { return [...(state.data?.journals || []), ...customEntries("journals")]; }
function syncCustomControls() {
  const customConfs = customEntries("conferences").length;
  const customJours = customEntries("journals").length;
  const cBtn = $("#custom-conf-toggle");
  if (cBtn) {
    cBtn.hidden = !customConfs;
    if (!customConfs && state.customOnly) { state.customOnly = false; cBtn.classList.remove("is-on"); cBtn.setAttribute("aria-pressed", "false"); }
  }
  const jBtn = $("#custom-jour-toggle");
  if (jBtn) {
    jBtn.hidden = !customJours;
    if (!customJours && state.jCustomOnly) { state.jCustomOnly = false; jBtn.classList.remove("is-on"); jBtn.setAttribute("aria-pressed", "false"); }
  }
  const bar = $("#cat-custom-bar");
  if (bar) {
    const valid = [...customSet].filter((k) => catalogByKey.has(k));
    bar.hidden = !valid.length;
    if (valid.length) $("#cat-custom-count").textContent = `已自选 ${valid.length} 项`;
  }
}

// ---------- 格式化 ----------
function fmtAoE(raw) { const [d, t] = raw.split(" "); return `${d} ${t.slice(0, 5)} AoE`; }
function fmtBJ(date, raw) { const bj = beijingString(date); const [d] = raw.split(" "); return bj.slice(0, 10) === d ? `北京 ${bj.slice(5)}` : `北京 ${bj}`; }
function fmtCountdown(ms) {
  if (ms <= 0) return "00:00:00";
  const s = Math.floor(ms / 1000), d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return d > 0 ? `${d} 天 ${p2(h)}:${p2(m)}:${p2(sec)}` : `${p2(h)}:${p2(m)}:${p2(sec)}`;
}
function fmtHour(ms) {
  if (ms <= 0) return "已截稿";
  const s = Math.floor(ms / 1000), d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  if (d > 0) return `${d} 天 ${h} 时`;
  if (h > 0) return `${h} 时`;
  return `${m} 分`;
}
function fmtMin(ms) {
  if (ms <= 0) return "已截稿";
  const s = Math.floor(ms / 1000), d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  if (d > 0) return `${d} 天 ${h} 时 ${m} 分`;
  if (h > 0) return `${h} 时 ${m} 分`;
  return `${m} 分`;
}
function badge(ccf) { return `<span class="badge badge--${ccf.toLowerCase()}"><i aria-hidden="true"></i>CCF ${ccf}</span>`; }
function starEl(star) { return star ? '<span class="star" role="img" aria-label="组内重点关注">★</span>' : ""; }
function cornerTab(ccf) { return `<span class="corner-tab tab--${ccf.toLowerCase()}" aria-label="CCF ${ccf}">${ccf}</span>`; }
function urgencyVar(ms) { const u = urgency(ms); return u === "urgent" ? "var(--rank-a)" : u === "warning" ? "var(--rank-b)" : u === "attention" ? "var(--urg-attention)" : "var(--ink)"; }
const LINK_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><path d="M15 3h6v6"/><path d="M10 14 21 3"/></svg>';
const CAL_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>';
const PIN_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>';

function cardEvents(edition) { return editionEvents(edition).filter((ev) => ev.key !== "decision_deadline"); }
function deadlineLi(ev, now) {
  const past = ev.date <= now;
  const comment = ev.comment ? ` <span class="deadline__comment">· ${esc(ev.comment)}</span>` : "";
  return `<li class="deadline${past ? " is-past" : ""}"><span class="deadline__label">${ev.label}${comment}</span><span class="deadline__times"><span class="mono">${fmtAoE(ev.raw)}</span><span class="mono bj">${fmtBJ(ev.date, ev.raw)}</span></span></li>`;
}
const PHASE_CLASS = { abstract_deadline: "submit", deadline: "submit", rebuttal_deadline: "rebuttal", decision_deadline: "notice", conference: "conf", tbd: "tbd" };
function phaseBadge(conf, now) { const ph = confPhase(conf, now); return `<span class="phase phase--${PHASE_CLASS[ph.key]}">${ph.label}</span>`; }

// ---------- 会议卡片 ----------
function confEstimateLine(conf) {
  const est = estimateNext(conf);
  if (!est) return "";
  const ab = est.abstract ? `摘要约 ${beijingString(est.abstract).slice(0, 10)} · ` : "";
  return `<p class="est-inline"><span class="est-tag">预估</span><span>'${String(est.year).slice(2)} ${ab}全文约 ${beijingString(est.deadline).slice(0, 10)}（往届推算）</span></p>`;
}
function confCard(conf, next, now, wide) {
  const ed = next ? next.edition : latestEdition(conf);
  const events = cardEvents(ed).slice(0, 3);
  const hasEd = conf.editions && conf.editions.length > 0;
  const year = hasEd ? `'${String(ed.year).slice(2)}` : "";
  const ms = next ? next.event.date - now : 0;
  const live = next && ms <= 5 * 86400000; // ≤5 天转为秒级动态
  const count = next
    ? `<div class="countdown countdown--${urgency(ms)}"><span class="countdown__num mono" ${live ? `data-countdown="${next.event.date.toISOString()}"` : `data-countdown-hour="${next.event.date.toISOString()}"`}>${live ? fmtCountdown(ms) : fmtHour(ms)}</span><span class="countdown__label">距${next.event.label}</span></div>`
    : hasEd
      ? `<div class="countdown countdown--past"><span class="countdown__num">本届已截稿</span><span class="countdown__label">数据中最近一届 ${year}</span>${confEstimateLine(conf)}</div>`
      : `<div class="countdown countdown--past"><span class="countdown__num">暂无截稿数据</span><span class="countdown__label">ccf-deadlines 暂未收录该会议</span></div>`;
  const siteUrl = ed.link || conf.dblp || "";
  const link = siteUrl ? `<a class="conf-link" href="${esc(siteUrl)}" target="_blank" rel="noopener" aria-label="${esc(conf.title)} 链接" title="${ed.link ? "官网" : "DBLP"}">${LINK_ICON}</a>` : "";
  const when = hasEd
    ? `<div class="conf-when"><span class="conf-when__date" title="${esc(ed.date)}">${CAL_ICON}${esc(fmtConfDateCN(ed.date))}</span>${ed.place ? `<span class="conf-when__place">${PIN_ICON}${esc(ed.place)}</span>` : ""}</div>`
    : `<div class="conf-when"><span class="conf-when__place">${esc(conf.publisher || conf.domainName || "")}</span></div>`;
  const customPill = conf.custom ? '<span class="custom-flag">自选</span>' : "";
  return `<article class="card conf-card ${wide ? "span-6" : "span-4"}" data-conf="${esc(conf.id)}" tabindex="0" role="button" aria-haspopup="dialog" aria-label="查看 ${esc(conf.title)} 详情">
    ${cornerTab(conf.ccf)}
    <div class="conf-card__head">
      <div class="conf-card__titlerow"><h3>${esc(conf.title)}${year ? ` <span class="year">${year}</span>` : ""}</h3>${starEl(conf.star)}${customPill}${phaseBadge(conf, now)}<span class="conf-card__icons">${favBtn(conf.id)}${link}</span></div>
    </div>
    <p class="conf-card__desc">${esc(conf.description)}</p>
    ${count}
    ${events.length ? `<ul class="deadlines">${events.map((ev) => deadlineLi(ev, now)).join("")}</ul>` : ""}
    ${when}
    <div class="conf-card__foot"><span class="conf-card__more">详情 →</span></div>
  </article>`;
}
const timeKey = (row) => (row.next ? row.next.event.date.getTime() : Infinity);
function sortRows(rows) {
  const r = [...rows];
  if (state.sort === "rank") r.sort((a, b) => (RANK_ORD[a.conf.ccf] - RANK_ORD[b.conf.ccf]) || timeKey(a) - timeKey(b));
  else if (state.sort === "fav") r.sort((a, b) => (isFav(b.conf.id) - isFav(a.conf.id)) || timeKey(a) - timeKey(b));
  else if (state.sort === "name") r.sort((a, b) => a.conf.title.localeCompare(b.conf.title));
  return r;
}
function currentConfRows(now = new Date()) {
  let rows = filterConfs(allConferences(), state, now);
  if (state.favOnly) rows = rows.filter((r) => isFav(r.conf.id));
  if (state.customOnly) rows = rows.filter((r) => r.conf.custom);
  return sortRows(rows);
}
function renderTimeline(rows, now) {
  const board = $("#conf-timeline");
  if (!rows.length) {
    board.innerHTML = '<p class="empty-note">没有符合条件的会议。</p>';
    return;
  }
  const base = timelinePoints(rows[0].conf, now);
  const bjNow = beijingString(now);
  const todayShort = `${Number(bjNow.slice(5, 7))}/${Number(bjNow.slice(8, 10))}`;
  const months = [];
  for (let i = 0; i < 12; i++) {
    const d = new Date(Date.UTC(base.start.getUTCFullYear(), base.start.getUTCMonth() + i, 1));
    const m = d.getUTCMonth() + 1;
    const yr = m === 1 ? `'${String(d.getUTCFullYear()).slice(2)} ` : "";
    months.push(`${yr}${m}月`);
  }
  const rowsHtml = rows.map(({ conf, next }) => {
    const ed = next ? next.edition : latestEdition(conf);
    const tl = timelinePoints(conf, now);
    const yr = conf.editions && conf.editions.length ? `'${String(ed.year).slice(2)}` : "";
    // 同轨相邻胶囊自动错行防压字
    const laneEnds = [];
    const laid = tl.points.map((p) => {
      const estW = Math.max(11, p.label.length * 1.45 + 3);
      const center = p.pct;
      const leftEdge = Math.max(0, center - (center / 100) * estW);
      let lane = laneEnds.findIndex((end) => leftEdge >= end + 1.2);
      if (lane === -1) { lane = laneEnds.length; laneEnds.push(0); }
      laneEnds[lane] = leftEdge + estW;
      return { ...p, lane };
    });
    const lanes = Math.max(1, laneEnds.length);
    const pills = laid.map((p) => `<span class="tl-pill tl-pill--${p.kind}" style="left:${p.pct.toFixed(2)}%;--p:${p.pct.toFixed(2)};--lane:${p.lane}" title="${esc(p.title)}">${esc(p.label)}</span>`).join("");
    const gridLines = months.map((_, idx) => idx ? `<span class="tl-tick" style="left:${(idx * 100 / 12).toFixed(2)}%"></span>` : "").join("");
    const mobPills = laid.length
      ? laid.map((p) => `<span class="tl-mobpill tl-pill--${p.kind}">${esc(p.label)}</span>`).join("")
      : '<span class="tl-empty">未来 12 个月暂无已公布节点</span>';
    return `<div class="tl-row" data-conf="${conf.id}" tabindex="0" role="button" aria-haspopup="dialog" aria-label="查看 ${esc(conf.title)} 详情">
      <div class="tl-name"><span class="badge badge--${conf.ccf.toLowerCase()}"><i aria-hidden="true"></i>${conf.ccf}</span><span class="tl-title">${esc(conf.title)} <span class="year">${yr}</span></span>${starEl(conf.star)}</div>
      <div class="tl-track" style="--lanes:${lanes}">${gridLines}<span class="tl-now" style="left:${tl.nowPct.toFixed(2)}%" aria-hidden="true"></span>${pills}</div>
      <div class="tl-mob">${mobPills}</div>
    </div>`;
  }).join("");

  board.innerHTML = `<div class="tl-head">
      <span class="tl-today-note">当前时间：<b class="mono">${bjNow}</b>（北京时间）</span>
      <div class="tl-legend">
        <span class="tl-leg"><i class="tl-dot-now"></i>今天</span>
        <span class="tl-leg"><i class="tl-dot tl-pill--submit"></i>提交</span>
        <span class="tl-leg"><i class="tl-dot tl-pill--rebuttal"></i>Rebuttal</span>
        <span class="tl-leg"><i class="tl-dot tl-pill--notice"></i>通知</span>
        <span class="tl-leg"><i class="tl-dot tl-pill--conf"></i>开会</span>
        <span class="tl-leg"><i class="tl-dot tl-pill--est"></i>往届预估</span>
      </div>
    </div>
    <div class="tl-months">
      <span class="tl-months__cap">会议（未来 12 个月）</span>
      <div class="tl-months__axis">
        ${months.map((m) => `<span>${m}</span>`).join("")}
        <span class="tl-now-tag" style="left:${base.nowPct.toFixed(2)}%;--p:${base.nowPct.toFixed(2)}%">今天 ${todayShort}</span>
      </div>
    </div>
    <div class="tl-rows">${rowsHtml}</div>`;
}

function renderConfs() {
  const now = new Date();
  const rows = currentConfRows(now);
  const isTL = state.confView === "timeline";
  $("#conf-grid").hidden = isTL;
  $("#conf-timeline").hidden = !isTL;
  if (isTL) {
    renderTimeline(rows, now);
  } else {
    $("#conf-grid").innerHTML = rows.length
      ? rows.map(({ conf, next }, i) => confCard(conf, next, now, i >= 9 && rows.length === 11)).join("")
      : '<p class="empty-note">没有符合条件的会议。</p>';
  }
}

// ---------- 期刊卡片 ----------
function sortedJournals() {
  let js = allJournals();
  if (state.jCustomOnly) js = js.filter((j) => j.custom);
  if (state.jsort === "rank") js.sort((a, b) => RANK_ORD[a.ccf] - RANK_ORD[b.ccf]);
  else if (state.jsort === "zone") js.sort((a, b) => ((a.cas2025?.zone ?? 99) - (b.cas2025?.zone ?? 99)) || (RANK_ORD[a.ccf] - RANK_ORD[b.ccf]));
  else if (state.jsort === "fav") js.sort((a, b) => isFav(b.id) - isFav(a.id));
  else if (state.jsort === "name") js.sort((a, b) => a.title.localeCompare(b.title));
  return js;
}
function journalSpecsHtml(j) {
  if (!j.cas2025) {
    return `<ul class="j-specs">
      <li class="j-spec"><span class="j-spec__k">所属领域</span><span class="j-spec__v">${esc(j.domainName || "CCF 推荐目录")}</span></li>
      <li class="j-spec"><span class="j-spec__k">出版商</span><span class="j-spec__v">${esc(j.publisher || "—")}</span></li>
      <li class="j-spec"><span class="j-spec__k">投稿方式</span><span class="j-spec__v">目录自选 · 滚动投稿</span></li>
    </ul>`;
  }
  const subs = j.cas2025.sub || [];
  const subVal = subs.map((s) => `<span class="j-subpill">${esc(s.name)} ${s.zone}区</span>`).join("");
  const metaVal = `IF ${j.if} · ${esc(j.publisher)}${j.oa ? " · " + esc(j.oa) : ""}`;
  const revVal = j.review ? esc(j.review) : "滚动投稿，无固定截稿日";
  return `<ul class="j-specs">
    ${subs.length ? `<li class="j-spec"><span class="j-spec__k">小类分区</span><span class="j-spec__v">${subVal}</span></li>` : ""}
    <li class="j-spec"><span class="j-spec__k">指标 / 出版</span><span class="j-spec__v">${metaVal}</span></li>
    <li class="j-spec"><span class="j-spec__k">审稿参考</span><span class="j-spec__v">${revVal}</span></li>
  </ul>`;
}
function renderJournals() {
  const list = sortedJournals();
  $("#journal-grid").innerHTML = list.map((j, i) => `
    <article class="card journal-card ${i >= 3 && list.length === 5 ? "span-6" : "span-4"}" data-journal="${esc(j.id)}" tabindex="0" role="button" aria-haspopup="dialog" aria-label="查看 ${esc(j.title)} 详情">
      ${cornerTab(j.ccf)}
      <div class="conf-card__head conf-card__head--row"><h3>${esc(j.title)}</h3>${starEl(j.star)}${j.custom ? '<span class="custom-flag">自选</span>' : ""}<span class="conf-card__icons">${favBtn(j.id)}${j.link ? `<a class="conf-link" href="${esc(j.link)}" target="_blank" rel="noopener" aria-label="${esc(j.title)} 链接" title="${j.custom ? "DBLP" : "官网"}">${LINK_ICON}</a>` : ""}</span></div>
      <p class="conf-card__desc">${esc(j.description)}</p>
      ${j.cas2025 ? `<p class="cas-line"><span class="cas-badge">中科院 2025 · ${esc(j.cas2025.category)} ${j.cas2025.zone}区</span>${j.cas2025.top ? '<span class="top-flag">Top</span>' : ""}</p>` : ""}
      ${journalSpecsHtml(j)}
      <div class="conf-card__foot"><span class="conf-card__more">详情 →</span></div>
    </article>`).join("");
}

// ---------- 日历导出 ----------
function downloadICS(ics, name) {
  const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar;charset=utf-8" }));
  const a = document.createElement("a"); a.href = url; a.download = name; a.click();
  URL.revokeObjectURL(url);
}

// ---------- 会议详情弹窗 ----------
function openConf(id) {
  const conf = allConferences().find((c) => c.id === id);
  if (!conf) return;
  const now = new Date();
  const next = nextDeadline(conf, now);
  const ed = next ? next.edition : latestEdition(conf);
  const hasEd = conf.editions && conf.editions.length > 0;
  const ph = confPhase(conf, now);
  const pts = editionEvents(ed).map((ev) => ({ label: ev.label + (ev.comment ? ` · ${ev.comment}` : ""), date: ev.date, raw: ev.raw, key: ev.key }));
  const cs = parseConfStart(ed.date);
  if (cs) pts.push({ label: "开会", date: cs, raw: ed.date, key: "conference" });
  pts.sort((a, b) => a.date - b.date);
  const nextIdx = pts.findIndex((p) => p.date > now);
  const tl = pts.map((p, i) => {
    const past = p.date <= now, isNext = i === nextIdx;
    const stateTxt = past ? "已过" : isNext ? `<span class="mono tl-count" data-countdown="${p.date.toISOString()}" style="color:${urgencyVar(p.date - now)}">${fmtCountdown(p.date - now)}</span>` : `<span class="tl-days" style="color:${urgencyVar(p.date - now)}">${Math.round((p.date - now) / 86400000)} 天</span>`;
    const dateStr = p.key === "conference" ? `${fmtConfDateCN(p.raw)}（${esc(p.raw)}）` : `${fmtAoE(p.raw)} · ${fmtBJ(p.date, p.raw)}`;
    return `<li class="tl-item${past ? " is-past" : ""}${isNext ? " is-next" : ""}"><span class="tl-dot" aria-hidden="true"></span><div class="tl-body"><span class="tl-label">${esc(p.label)}</span><span class="tl-date mono">${dateStr}</span></div><span class="tl-state">${stateTxt}</span></li>`;
  }).join("");
  const est = estimateNext(conf);
  const estHtml = est ? `<div class="modal-est"><h3>下届预估 · '${String(est.year).slice(2)}</h3><p>${est.abstract ? `摘要约 ${beijingString(est.abstract).slice(0, 10)} · ` : ""}全文约 ${beijingString(est.deadline).slice(0, 10)}（北京时间）</p><p class="muted">基于 '${String(est.sourceYear).slice(2)} 届推算，仅供参考，以官网 CFP 为准。</p></div>` : "";
  const others = conf.editions.filter((e) => e.id !== ed.id).sort((a, b) => b.year - a.year);
  const othersHtml = others.length ? `<div class="modal-others"><h3>历届</h3>${others.map((o) => `<div class="modal-other"><span class="mono">'${String(o.year).slice(2)}</span>${o.link ? `<a class="link" href="${esc(o.link)}" target="_blank" rel="noopener">官网</a>` : ""}<span class="muted">${cardEvents(o).map((ev) => ev.label + " " + ev.raw.slice(0, 10)).join(" · ") || "无数据"}</span></div>`).join("")}</div>` : "";
  const countHtml = next
    ? `<div class="countdown countdown--${urgency(next.event.date - now)} modal-count"><span class="countdown__num mono" data-countdown="${next.event.date.toISOString()}">${fmtCountdown(next.event.date - now)}</span><span class="countdown__label">距${next.event.label}</span></div>`
    : `<div class="countdown countdown--past modal-count"><span class="countdown__num">${hasEd ? "本届已截稿" : "暂无截稿数据"}</span></div>`;
  const introHtml = conf.intro ? `<p class="modal-intro">${esc(conf.intro)}</p>` : "";
  const siteUrl = ed.link || conf.dblp || "";
  const removeBtn = conf.custom ? `<button class="btn btn--secondary" type="button" id="modal-untrack" data-untrack="${esc(conf.catalogKey)}">移出自选</button>` : "";
  const actions = `<div class="modal-actions">${pts.length ? '<button class="btn btn--secondary" type="button" id="modal-ics">下载 .ics（苹果/安卓）</button>' : ""}${!conf.custom ? `<a class="btn btn--secondary" href="${WEBCAL}">订阅日历</a>` : ""}${siteUrl ? `<a class="btn btn--secondary" href="${esc(siteUrl)}" target="_blank" rel="noopener">${ed.link ? "会议官网" : "DBLP 目录"}</a>` : ""}${removeBtn}</div>${pts.length ? '<p class="modal-calhint muted">苹果日历可点“订阅日历”自动更新；安卓下载 .ics 导入。</p>' : ""}`;
  $("#conf-dialog-body").innerHTML = `
    <div class="modal-head"><div class="modal-title">${badge(conf.ccf)}${starEl(conf.star)}${conf.custom ? '<span class="custom-flag">自选</span>' : ""}<h2>${esc(conf.title)}${hasEd ? ` <span class="year">'${String(ed.year).slice(2)}</span>` : ""}</h2><span class="phase phase--${PHASE_CLASS[ph.key]}">${ph.label}</span></div><button class="modal-close" type="button" aria-label="关闭">×</button></div>
    <p class="modal-desc">${esc(conf.description)}</p>
    ${introHtml}
    ${hasEd ? `<p class="modal-meta">${esc(fmtConfDateCN(ed.date))}（${esc(ed.date)}）${ed.place ? " · " + esc(ed.place) : ""}</p>` : `<p class="modal-meta">${esc(conf.domainName || "")}${conf.publisher ? " · " + esc(conf.publisher) : ""}</p>`}
    ${countHtml}
    ${tl ? `<h3 class="modal-sub">截稿时间线</h3><ol class="timeline">${tl}</ol>` : ""}
    ${estHtml}
    ${actions}
    ${othersHtml}`;
  const dlg = $("#conf-dialog");
  dlg.showModal();
  const icsBtn = $("#modal-ics");
  if (icsBtn) icsBtn.addEventListener("click", () => downloadICS(buildICSForConf(conf), `${conf.id.replace(/[^a-z0-9_-]/gi, "-")}.ics`));
  const untrackBtn = $("#modal-untrack");
  if (untrackBtn) untrackBtn.addEventListener("click", () => { toggleCustom(untrackBtn.dataset.untrack); dlg.close(); });
  $(".modal-close", dlg).addEventListener("click", () => dlg.close());
}

// ---------- 期刊详情弹窗 ----------
function openJournal(id) {
  const j = allJournals().find((x) => x.id === id);
  if (!j) return;
  const introHtml = j.intro ? `<p class="modal-intro">${esc(j.intro)}</p>` : "";
  const removeBtn = j.custom ? `<button class="btn btn--secondary" type="button" id="modal-untrack" data-untrack="${esc(j.catalogKey)}">移出自选</button>` : "";
  $("#conf-dialog-body").innerHTML = `
    <div class="modal-head"><div class="modal-title">${badge(j.ccf)}${starEl(j.star)}${j.custom ? '<span class="custom-flag">自选</span>' : ""}<h2>${esc(j.title)}</h2></div><button class="modal-close" type="button" aria-label="关闭">×</button></div>
    <p class="modal-desc">${esc(j.description)}</p>
    ${introHtml}
    ${j.cas2025 ? `<p class="cas-line"><span class="cas-badge">中科院 2025 · ${esc(j.cas2025.category)} ${j.cas2025.zone}区</span>${j.cas2025.top ? '<span class="top-flag">Top</span>' : ""}</p>` : ""}
    ${journalSpecsHtml(j)}
    <div class="modal-actions">${j.link ? `<a class="btn btn--secondary" href="${esc(j.link)}" target="_blank" rel="noopener">${j.custom ? "DBLP 目录" : "期刊官网"}</a>` : ""}${removeBtn}</div>`;
  const dlg = $("#conf-dialog");
  dlg.showModal();
  const untrackBtn = $("#modal-untrack");
  if (untrackBtn) untrackBtn.addEventListener("click", () => { toggleCustom(untrackBtn.dataset.untrack); dlg.close(); });
  $(".modal-close", dlg).addEventListener("click", () => dlg.close());
}

// ---------- CCF 目录 ----------
const catState = { q: "", rank: [], type: "all", domain: "1" };
function catalogItemKey(dom, type, rank, it) { return `${dom.id}-${type}-${rank}-${it.seq}`; }
function indexCatalog() {
  catalogByKey.clear();
  if (!catalog) return;
  for (const dom of catalog.domains) {
    for (const rank of ["A", "B", "C"]) {
      for (const type of ["conferences", "journals"]) {
        for (const it of (dom[type][rank] || [])) {
          catalogByKey.set(catalogItemKey(dom, type, rank, it), { domainName: dom.name, type, rank, item: it });
        }
      }
    }
  }
}
function toggleCustom(key) {
  if (customSet.has(key)) customSet.delete(key); else customSet.add(key);
  saveCustom();
  refreshAllViews();
}
function refreshAllViews() {
  syncCustomControls();
  renderHead();
  renderConfs();
  renderJournals();
  renderCatalog();
  const total = catalog ? catalog.domains.reduce((s, d) => s + ["A", "B", "C"].reduce((t, r) => t + (d.journals[r] || []).length + (d.conferences[r] || []).length, 0), 0) : 0;
  renderPills(total);
}
function rosterMatch(it, type) {
  if (!state.data) return null;
  const norm = (s) => String(s || "").trim().toLowerCase();
  const ab = norm(it.abbr), fn = norm(it.full_name);
  if (type === "conferences") {
    return state.data.conferences.find((c) => norm(c.title) === ab || norm(c.description) === fn) || null;
  }
  return state.data.journals.find((j) => norm(j.title) === ab || norm(j.description) === fn) || null;
}
function renderCatalog() {
  if (!catalog) return;
  const q = catState.q.toLowerCase();
  let html = "";
  for (const dom of catalog.domains) {
    if (catState.domain !== "all" && String(dom.id) !== catState.domain) continue;
    const groups = [];
    for (const rank of ["A", "B", "C"]) {
      if (catState.rank.length && !catState.rank.includes(rank)) continue;
      for (const type of ["conferences", "journals"]) {
        if (catState.type !== "all" && catState.type !== type) continue;
        const items = (dom[type][rank] || []).filter((it) => !q || (it.abbr || "").toLowerCase().includes(q) || (it.full_name || "").toLowerCase().includes(q));
        if (items.length) groups.push({ type, rank, items });
      }
    }
    if (!groups.length) continue;
    html += `<section class="cat-domain"><h3>${esc(dom.name)}</h3>`;
    for (const g of groups) {
      html += `<div class="cat-group"><p class="cat-group__label"><span class="badge badge--${g.rank.toLowerCase()}"><i aria-hidden="true"></i>CCF ${g.rank}</span> ${g.type === "journals" ? "期刊" : "会议"} · ${g.items.length} 个</p><table class="cat-table"><thead><tr><th>简称</th><th>全称</th><th>出版社</th><th></th><th></th></tr></thead><tbody>`;
      for (const it of g.items) {
        const key = catalogItemKey(dom, g.type, g.rank, it);
        const hit = rosterMatch(it, g.type);
        const hasDl = g.type === "conferences" && Boolean(catIndex[key]);
        const rosterBtn = hit
          ? `<button class="cat-roster" type="button" data-roster-type="${g.type}" data-roster-id="${hit.id}" title="查看组内清单详情">组内已收</button>`
          : "";
        const trackOn = customSet.has(key);
        const trackCell = hit
          ? `<td class="cat-act"><span class="cat-in">已收录</span></td>`
          : `<td class="cat-act"><button class="cat-track${trackOn ? " is-on" : ""}" type="button" data-track="${key}" aria-pressed="${trackOn}" title="${hasDl ? "有 ccf-deadlines 截稿同步" : g.type === "journals" ? "加到期刊页签" : "加到会议页签（暂无截稿数据）"}">${trackOn ? "已跟踪" : "+ 跟踪"}</button></td>`;
        html += `<tr><td class="cat-abbr">${esc(it.abbr || "—")}${rosterBtn}</td><td class="cat-full">${esc(it.full_name)}</td><td class="cat-pub">${esc(it.publisher || "")}</td><td class="cat-link">${it.url ? `<a class="conf-link" href="${esc(it.url)}" target="_blank" rel="noopener" aria-label="链接">${LINK_ICON}</a>` : ""}</td>${trackCell}</tr>`;
      }
      html += `</tbody></table></div>`;
    }
    html += `</section>`;
  }
  $("#catalog-body").innerHTML = html || '<p class="empty-note">无匹配条目。</p>';
}
function populateDomainSelect() {
  const sel = $("#cat-domain");
  sel.innerHTML = '<option value="all">全部领域</option>' + catalog.domains.map((d) => `<option value="${d.id}">${esc(d.name)}</option>`).join("");
  sel.value = catState.domain;
}

// ---------- 页头最近截稿 ----------
function renderPills(catCount) {
  const nc = allConferences().length, nj = allJournals().length;
  $("#head-pills").innerHTML = `<span class="pill"><b>${nc}</b> 会议</span><span class="pill"><b>${nj}</b> 期刊</span>` + (catCount ? `<span class="pill"><b>${catCount}</b> 目录条目</span>` : "");
}

function renderHead() {
  const now = new Date();
  const all = [];
  for (const c of allConferences()) for (const ed of c.editions) for (const ev of cardEvents(ed)) if (ev.date > now) all.push({ conf: c, ed, ev });
  all.sort((a, b) => a.ev.date - b.ev.date);
  const box = $("#head-nearest"), top = all.slice(0, 3);
  if (!top.length) { box.className = "head-nearest head-nearest--none"; box.textContent = "暂无未来截稿 · 下届 CFP 发布后自动更新"; return; }
  box.className = "head-nearest";
  box.innerHTML = '<span class="hn-title">最近截稿</span>' + top.map((f, i) => {
    const ms = f.ev.date - now;
    const cd = i === 0
      ? `<span class="hn-count mono" data-countdown="${f.ev.date.toISOString()}" style="color:${urgencyVar(ms)}">${fmtCountdown(ms)}</span>`
      : `<span class="hn-count mono" data-countdown-min="${f.ev.date.toISOString()}" style="color:${urgencyVar(ms)}">${fmtMin(ms)}</span>`;
    return `<button class="hn-item" type="button" data-conf="${f.conf.id}" style="--i:${i}" aria-label="查看 ${esc(f.conf.title)} 详情"><span class="hn-conf">${esc(f.conf.title)} '${String(f.ed.year).slice(2)} ${f.ev.label}</span>${cd}</button>`;
  }).join("");
}

function tick() {
  const now = new Date();
  let expired = false;
  document.querySelectorAll("[data-countdown]").forEach((el) => {
    const ms = new Date(el.dataset.countdown) - now;
    if (ms <= 0) expired = true;
    el.textContent = reduceMotion ? (ms <= 0 ? "已截稿" : `${Math.floor(ms / 86400000)} 天`) : fmtCountdown(ms);
  });
  if (expired) { renderConfs(); renderHead(); }
}
function tickHour() {
  const now = new Date();
  document.querySelectorAll("[data-countdown-hour]").forEach((el) => {
    const ms = new Date(el.dataset.countdownHour) - now;
    el.textContent = reduceMotion ? (ms <= 0 ? "已截稿" : `${Math.floor(ms / 86400000)} 天`) : fmtHour(ms);
    if (el.parentElement) el.parentElement.className = `countdown countdown--${urgency(ms)}`;
  });
  document.querySelectorAll("[data-countdown-min]").forEach((el) => {
    const ms = new Date(el.dataset.countdownMin) - now;
    el.textContent = reduceMotion ? (ms <= 0 ? "已截稿" : `${Math.floor(ms / 86400000)} 天`) : fmtMin(ms);
  });
}

// ---------- 绑定 ----------
function bindFilters() {
  document.querySelectorAll("[data-ccf]").forEach((btn) => btn.addEventListener("click", () => {
    const v = btn.dataset.ccf;
    if (v === "all") state.ccf = [];
    else if (state.ccf.includes(v)) state.ccf = state.ccf.filter((x) => x !== v);
    else state.ccf = [...state.ccf, v];
    document.querySelectorAll("[data-ccf]").forEach((b) => { const on = b.dataset.ccf === "all" ? !state.ccf.length : state.ccf.includes(b.dataset.ccf); b.classList.toggle("is-on", on); b.setAttribute("aria-pressed", String(on)); });
    renderConfs();
  }));
  const bindToggle = (id, key) => { const btn = $(id); btn.addEventListener("click", () => { state[key] = !state[key]; btn.classList.toggle("is-on", state[key]); btn.setAttribute("aria-pressed", String(state[key])); renderConfs(); }); };
  bindToggle("#star-toggle", "starOnly");
  bindToggle("#upcoming-toggle", "upcomingOnly");
  bindToggle("#fav-toggle", "favOnly");
  bindToggle("#custom-conf-toggle", "customOnly");
  $("#custom-jour-toggle").addEventListener("click", () => {
    state.jCustomOnly = !state.jCustomOnly;
    const btn = $("#custom-jour-toggle");
    btn.classList.toggle("is-on", state.jCustomOnly);
    btn.setAttribute("aria-pressed", String(state.jCustomOnly));
    renderJournals();
  });
  $("#conf-search").addEventListener("input", (e) => { state.query = e.target.value; renderConfs(); });
  $("#conf-sort").addEventListener("change", (e) => { state.sort = e.target.value; renderConfs(); });
  document.querySelectorAll("[data-conf-view]").forEach((btn) => btn.addEventListener("click", () => {
    state.confView = btn.dataset.confView;
    document.querySelectorAll("[data-conf-view]").forEach((b) => {
      const on = b === btn;
      b.classList.toggle("is-on", on);
      b.setAttribute("aria-pressed", String(on));
    });
    renderConfs();
  }));
  $("#conf-timeline").addEventListener("click", (e) => {
    const row = e.target.closest("[data-conf]");
    if (row) openConf(row.dataset.conf);
  });
  $("#conf-timeline").addEventListener("keydown", (e) => {
    if ((e.key === "Enter" || e.key === " ") && e.target.matches("[data-conf]")) { e.preventDefault(); openConf(e.target.dataset.conf); }
  });
  $("#journal-sort").addEventListener("change", (e) => { state.jsort = e.target.value; renderJournals(); });
  $("#conf-grid").addEventListener("click", (e) => {
    const fav = e.target.closest("[data-fav]"); if (fav) { toggleFav(fav.dataset.fav); renderConfs(); return; }
    if (e.target.closest(".conf-link")) return;
    const card = e.target.closest("[data-conf]"); if (card) openConf(card.dataset.conf);
  });
  $("#conf-grid").addEventListener("keydown", (e) => {
    if ((e.key === "Enter" || e.key === " ") && e.target.matches("[data-conf]")) { e.preventDefault(); openConf(e.target.dataset.conf); }
  });
  $("#journal-grid").addEventListener("click", (e) => {
    const fav = e.target.closest("[data-fav]"); if (fav) { toggleFav(fav.dataset.fav); renderJournals(); return; }
    if (e.target.closest(".conf-link")) return;
    const card = e.target.closest("[data-journal]"); if (card) openJournal(card.dataset.journal);
  });
  $("#journal-grid").addEventListener("keydown", (e) => {
    if ((e.key === "Enter" || e.key === " ") && e.target.matches("[data-journal]")) { e.preventDefault(); openJournal(e.target.dataset.journal); }
  });
  $("#export-ics").addEventListener("click", () => {
    const list = currentConfRows().map((r) => r.conf);
    downloadICS(buildICS(list.length ? list : allConferences()), "hpc-deadlines.ics");
  });
  $("#catalog-body").addEventListener("click", (e) => {
    const trk = e.target.closest("[data-track]");
    if (trk) { toggleCustom(trk.dataset.track); return; }
    const btn = e.target.closest("[data-roster-id]");
    if (!btn) return;
    if (btn.dataset.rosterType === "conferences") openConf(btn.dataset.rosterId);
    else openJournal(btn.dataset.rosterId);
  });
  $("#copy-custom-link").addEventListener("click", async () => {
    const valid = [...customSet].filter((k) => catalogByKey.has(k));
    if (!valid.length) return;
    const u = new URL(location.href);
    u.searchParams.set("track", valid.join(","));
    u.hash = "#conferences";
    const btn = $("#copy-custom-link");
    try {
      await navigator.clipboard.writeText(u.toString());
      btn.textContent = "已复制分享链接";
    } catch (e) {
      history.replaceState(null, "", u.search + location.hash);
      btn.textContent = "已更新地址栏链接";
    }
    setTimeout(() => { btn.textContent = "复制自选分享链接"; }, 2200);
  });
  $("#clear-custom").addEventListener("click", () => {
    customSet.clear();
    saveCustom();
    refreshAllViews();
  });
  $("#head-nearest").addEventListener("click", (e) => { const it = e.target.closest("[data-conf]"); if (it) openConf(it.dataset.conf); });
  // 目录筛选
  $("#cat-search").addEventListener("input", (e) => { catState.q = e.target.value; renderCatalog(); });
  $("#cat-domain").addEventListener("change", (e) => { catState.domain = e.target.value; renderCatalog(); });
  document.querySelectorAll("[data-cat-rank]").forEach((b) => b.addEventListener("click", () => {
    const v = b.dataset.catRank;
    if (v === "all") catState.rank = [];
    else if (catState.rank.includes(v)) catState.rank = catState.rank.filter((x) => x !== v);
    else catState.rank = [...catState.rank, v];
    document.querySelectorAll("[data-cat-rank]").forEach((x) => { const on = x.dataset.catRank === "all" ? !catState.rank.length : catState.rank.includes(x.dataset.catRank); x.classList.toggle("is-on", on); x.setAttribute("aria-pressed", String(on)); });
    renderCatalog();
  }));
  document.querySelectorAll("[data-cat-type]").forEach((b) => b.addEventListener("click", () => {
    catState.type = b.dataset.catType;
    document.querySelectorAll("[data-cat-type]").forEach((x) => { const on = x === b; x.classList.toggle("is-on", on); x.setAttribute("aria-pressed", String(on)); });
    renderCatalog();
  }));
}

const VIEWS = ["conferences", "journals", "catalog", "note"];
let currentView = null;
function showView(name, push = false) {
  if (!VIEWS.includes(name)) name = "conferences";
  document.querySelectorAll("[data-view-panel]").forEach((p) => { p.hidden = p.dataset.viewPanel !== name; });
  document.querySelectorAll(".nav__link[data-view]").forEach((a) => { if (a.dataset.view === name) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
  window.scrollTo(0, 0);
  if (push && currentView !== name && location.hash !== "#" + name) history.pushState(null, "", "#" + name);
  else if (!push) history.replaceState(null, "", "#" + name);
  currentView = name;
}

async function init() {
  const res = await fetch("data.json");
  state.data = await res.json();
  const synced = (state.data.upstream.synced_at || "").slice(0, 10);
  $("#sync-line").innerHTML = `数据来源 ccf-deadlines（MIT）${synced ? " · 同步于&nbsp;" + synced : ""}`;
  renderHead(); renderConfs(); renderJournals(); renderPills(); bindFilters();
  Promise.all([
    fetch("catalog.json").then((r) => r.json()),
    fetch("catalog-deadlines.json").then((r) => r.ok ? r.json() : {}).catch(() => ({})),
  ]).then(([c, idx]) => {
    catalog = c;
    catIndex = idx || {};
    indexCatalog();
    loadCustomFromURL();
    populateDomainSelect();
    refreshAllViews();
  }).catch(() => {});
  document.querySelectorAll("[data-view]").forEach((el) => el.addEventListener("click", (e) => { e.preventDefault(); showView(el.dataset.view, true); }));
  window.addEventListener("hashchange", () => showView(location.hash.slice(1)));
  window.addEventListener("popstate", () => showView(location.hash.slice(1)));
  showView(location.hash.slice(1) || "conferences");
  const dlg = $("#conf-dialog");
  dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
  // 回到顶部
  const toTop = $("#to-top");
  window.addEventListener("scroll", () => toTop.classList.toggle("is-visible", window.scrollY > 600), { passive: true });
  toTop.addEventListener("click", () => window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" }));
  setInterval(tick, 1000);
  setInterval(tickHour, 60000);
  tickHour();
}

init();