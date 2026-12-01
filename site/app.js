import { deadlineToUTC, beijingString, editionEvents, nextDeadline, filterConfs, latestEdition, buildICS, urgency, confPhase, estimateNext, buildICSForConf, parseConfStart } from "./logic.js";

const state = { data: null, ccf: "all", starOnly: false, upcomingOnly: false, query: "" };
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

// 主题：日间 / 夜间 / 跟随系统，localStorage 持久化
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
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const p2 = (n) => String(n).padStart(2, "0");

function fmtAoE(raw) {
  const [d, t] = raw.split(" ");
  return `${d} ${t.slice(0, 5)} AoE`;
}
function fmtBJ(date, raw) {
  const bj = beijingString(date);
  const [d, t] = raw.split(" ");
  return bj.slice(0, 10) === d ? `北京 ${bj.slice(5)}` : `北京 ${bj}`;
}
// 卡片与页头共用秒级动态倒计时
function fmtCountdown(ms) {
  if (ms <= 0) return "00:00:00";
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return d > 0 ? `${d} 天 ${p2(h)}:${p2(m)}:${p2(sec)}` : `${p2(h)}:${p2(m)}:${p2(sec)}`;
}
// 列表卡片用小时粒度（降低刷新负载）；页头与弹窗用秒级
function fmtHour(ms) {
  if (ms <= 0) return "已截稿";
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d > 0) return `${d} 天 ${h} 时`;
  if (h > 0) return `${h} 时`;
  return `${m} 分`;
}
function badge(ccf) {
  return `<span class="badge badge--${ccf.toLowerCase()}"><i aria-hidden="true"></i>CCF ${ccf}</span>`;
}
function starEl(star) {
  return star ? '<span class="star" role="img" aria-label="组内重点关注">★</span>' : "";
}

// 卡片展示的截稿事件（不含录用通知）
function cardEvents(edition) {
  return editionEvents(edition).filter((ev) => ev.key !== "decision_deadline");
}

function deadlineLi(ev, now) {
  const past = ev.date <= now;
  const comment = ev.comment ? ` <span class="deadline__comment">· ${esc(ev.comment)}</span>` : "";
  return `<li class="deadline${past ? " is-past" : ""}">
    <span class="deadline__label">${ev.label}${comment}</span>
    <span class="deadline__times"><span class="mono">${fmtAoE(ev.raw)}</span><span class="mono bj">${fmtBJ(ev.date, ev.raw)}</span></span>
  </li>`;
}

const PHASE_CLASS = { abstract_deadline: "submit", deadline: "submit", rebuttal_deadline: "rebuttal", decision_deadline: "notice", conference: "conf", tbd: "tbd" };
function phaseBadge(conf, now) {
  const ph = confPhase(conf, now);
  return `<span class="phase phase--${PHASE_CLASS[ph.key]}">${ph.label}</span>`;
}

function confCard(conf, next, now, wide) {
  const ed = next ? next.edition : latestEdition(conf);
  const events = cardEvents(ed).slice(0, 3);
  const year = `'${String(ed.year).slice(2)}`;
  const count = next
    ? `<div class="countdown countdown--${urgency(next.event.date - now)}"><span class="countdown__num mono" data-countdown-hour="${next.event.date.toISOString()}">${fmtHour(next.event.date - now)}</span><span class="countdown__label">距${next.event.label}</span></div>`
    : `<div class="countdown countdown--past"><span class="countdown__num">本届已截稿</span><span class="countdown__label">数据中最近一届 ${year}</span></div>`;
  const link = ed.link
    ? `<a class="conf-link" href="${esc(ed.link)}" target="_blank" rel="noopener" aria-label="${esc(conf.title)} 官网" title="官网"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><path d="M15 3h6v6"/><path d="M10 14 21 3"/></svg></a>`
    : "";
  const cal = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>';
  const pin = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>';
  const when = `<div class="conf-when"><span class="conf-when__date">${cal}${esc(ed.date)}</span>${ed.place ? `<span class="conf-when__place">${pin}${esc(ed.place)}</span>` : ""}</div>`;
  return `<article class="card conf-card ${wide ? "span-6" : "span-4"}" data-conf="${conf.id}" tabindex="0" role="button" aria-haspopup="dialog" aria-label="查看 ${esc(conf.title)} 详情">
    <div class="conf-card__head">${badge(conf.ccf)}${starEl(conf.star)}<h3>${esc(conf.title)} <span class="year">${year}</span></h3>${phaseBadge(conf, now)}${link}</div>
    <p class="conf-card__desc">${esc(conf.description)}</p>
    ${count}
    <ul class="deadlines">${events.map((ev) => deadlineLi(ev, now)).join("")}</ul>
    ${when}
    <div class="conf-card__foot"><span class="conf-card__more">详情 →</span></div>
  </article>`;
}

function renderConfs() {
  const now = new Date();
  const rows = filterConfs(state.data.conferences, state, now);
  const grid = $("#conf-grid");
  grid.innerHTML = rows.length
    ? rows.map(({ conf, next }, i) => confCard(conf, next, now, i >= 9 && rows.length === 11)).join("")
    : '<p class="empty-note">没有符合条件的会议。</p>';
}

function renderJournals() {
  const grid = $("#journal-grid");
  grid.innerHTML = state.data.journals.map((j, i) => `
    <article class="card journal-card ${i >= 3 ? "span-6" : "span-4"}">
      <div class="conf-card__head">${badge(j.ccf)}${starEl(j.star)}<h3>${esc(j.title)}</h3>
        <a class="link conf-card__site" href="${esc(j.link)}" target="_blank" rel="noopener">官网</a></div>
      <p class="conf-card__desc">${esc(j.description)}</p>
      <p class="cas-line"><span class="cas-badge">中科院 2025 · ${esc(j.cas2025.category)} ${j.cas2025.zone}区</span>${j.cas2025.top ? '<span class="top-flag">Top</span>' : ""}</p>
      <p class="journal-meta">IF ${j.if} · ${esc(j.publisher)} · 滚动投稿，无固定截稿日</p>
    </article>`).join("");
}

function downloadICS(ics, name) {
  const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url; a.download = name; a.click();
  URL.revokeObjectURL(url);
}

function googleCalUrl(conf, ed, ev) {
  const stamp = (d) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const text = `${conf.title} '${String(ed.year).slice(2)} ${ev.label}`;
  return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(text)}&dates=${stamp(ev.date)}/${stamp(new Date(ev.date.getTime() + 3600000))}&details=${encodeURIComponent(conf.description)}`;
}

function openConf(id) {
  const conf = state.data.conferences.find((c) => c.id === id);
  if (!conf) return;
  const now = new Date();
  const next = nextDeadline(conf, now);
  const ed = next ? next.edition : latestEdition(conf);
  const ph = confPhase(conf, now);
  const pts = editionEvents(ed).map((ev) => ({ label: ev.label + (ev.comment ? ` · ${ev.comment}` : ""), date: ev.date, raw: ev.raw, key: ev.key }));
  const cs = parseConfStart(ed.date);
  if (cs) pts.push({ label: "开会", date: cs, raw: ed.date, key: "conference" });
  pts.sort((a, b) => a.date - b.date);
  const nextIdx = pts.findIndex((p) => p.date > now);
  const tl = pts.map((p, i) => {
    const past = p.date <= now;
    const isNext = i === nextIdx;
    const stateTxt = past ? "已过" : isNext ? `<span class="mono tl-count" data-countdown="${p.date.toISOString()}">${fmtCountdown(p.date - now)}</span>` : "未到";
    const dateStr = p.key === "conference" ? esc(p.raw) : `${fmtAoE(p.raw)} · ${fmtBJ(p.date, p.raw)}`;
    return `<li class="tl-item${past ? " is-past" : ""}${isNext ? " is-next" : ""}"><span class="tl-dot" aria-hidden="true"></span><div class="tl-body"><span class="tl-label">${esc(p.label)}</span><span class="tl-date mono">${dateStr}</span></div><span class="tl-state">${stateTxt}</span></li>`;
  }).join("");
  const est = estimateNext(conf);
  const estHtml = est ? `<div class="modal-est"><h3>下届预估 · '${String(est.year).slice(2)}</h3><p>${est.abstract ? `摘要约 ${beijingString(est.abstract).slice(0, 10)} · ` : ""}全文约 ${beijingString(est.deadline).slice(0, 10)}（北京时间）</p><p class="muted">基于 '${String(est.sourceYear).slice(2)} 届推算，仅供参考，以官网 CFP 为准。</p></div>` : "";
  const others = conf.editions.filter((e) => e.id !== ed.id).sort((a, b) => b.year - a.year);
  const othersHtml = others.length ? `<div class="modal-others"><h3>历届</h3>${others.map((o) => `<div class="modal-other"><span class="mono">'${String(o.year).slice(2)}</span>${o.link ? `<a class="link" href="${esc(o.link)}" target="_blank" rel="noopener">官网</a>` : ""}<span class="muted">${cardEvents(o).map((ev) => ev.label + " " + ev.raw.slice(0, 10)).join(" · ") || "无数据"}</span></div>`).join("")}</div>` : "";
  const countHtml = next
    ? `<div class="countdown countdown--${urgency(next.event.date - now)} modal-count"><span class="countdown__num mono" data-countdown="${next.event.date.toISOString()}">${fmtCountdown(next.event.date - now)}</span><span class="countdown__label">距${next.event.label}</span></div>`
    : `<div class="countdown countdown--past modal-count"><span class="countdown__num">本届已截稿</span></div>`;
  const actions = `<div class="modal-actions"><button class="btn btn--secondary" type="button" id="modal-ics">导出 .ics</button>${next ? `<a class="btn btn--secondary" href="${googleCalUrl(conf, ed, next.event)}" target="_blank" rel="noopener">加入 Google 日历</a>` : ""}${ed.link ? `<a class="btn btn--secondary" href="${esc(ed.link)}" target="_blank" rel="noopener">会议官网</a>` : ""}</div>`;
  $("#conf-dialog-body").innerHTML = `
    <div class="modal-head"><div class="modal-title">${badge(conf.ccf)}${starEl(conf.star)}<h2>${esc(conf.title)} <span class="year">'${String(ed.year).slice(2)}</span></h2><span class="phase phase--${PHASE_CLASS[ph.key]}">${ph.label}</span></div><button class="modal-close" type="button" aria-label="关闭">×</button></div>
    <p class="modal-desc">${esc(conf.description)}</p>
    <p class="modal-meta">${esc(ed.date)}${ed.place ? " · " + esc(ed.place) : ""}</p>
    ${countHtml}
    <h3 class="modal-sub">截稿时间线</h3>
    <ol class="timeline">${tl}</ol>
    ${estHtml}
    ${actions}
    ${othersHtml}`;
  const dlg = $("#conf-dialog");
  dlg.showModal();
  $("#modal-ics").addEventListener("click", () => downloadICS(buildICSForConf(conf), `${conf.id}.ics`));
  $(".modal-close", dlg).addEventListener("click", () => dlg.close());
}

function renderHead() {
  const now = new Date();
  const all = [];
  for (const c of state.data.conferences) {
    for (const ed of c.editions) {
      for (const ev of cardEvents(ed)) {
        if (ev.date > now) all.push({ conf: c, ed, ev });
      }
    }
  }
  all.sort((a, b) => a.ev.date - b.ev.date);
  const box = $("#head-nearest");
  const f = all[0];
  if (!f) {
    box.className = "head-nearest head-nearest--none";
    box.textContent = "暂无未来截稿 · 下届 CFP 发布后自动更新";
    return;
  }
  box.className = "head-nearest";
  box.innerHTML = `
    <span class="head-nearest__label">最近截稿</span>
    <span class="head-nearest__conf">${esc(f.conf.title)} '${String(f.ed.year).slice(2)} ${f.ev.label}</span>
    <span class="head-nearest__count mono" data-countdown="${f.ev.date.toISOString()}">${fmtCountdown(f.ev.date - now)}</span>`;
}

function tick() {
  const now = new Date();
  let expired = false;
  document.querySelectorAll("[data-countdown]").forEach((el) => {
    const ms = new Date(el.dataset.countdown) - now;
    if (ms <= 0) expired = true;
    // reduced motion：只保留天粒度，避免每秒刷新被视为动效
    el.textContent = reduceMotion ? (ms <= 0 ? "已截稿" : `${Math.floor(ms / 86400000)} 天`) : fmtCountdown(ms);
  });
  if (expired) { renderConfs(); renderHead(); }
}
// 卡片小时粒度：每分钟刷新一次，紧迫度配色随之更新
function tickHour() {
  const now = new Date();
  document.querySelectorAll("[data-countdown-hour]").forEach((el) => {
    const ms = new Date(el.dataset.countdownHour) - now;
    el.textContent = reduceMotion ? (ms <= 0 ? "已截稿" : `${Math.floor(ms / 86400000)} 天`) : fmtHour(ms);
    if (el.parentElement) el.parentElement.className = `countdown countdown--${urgency(ms)}`;
  });
}

function bindFilters() {
  document.querySelectorAll("[data-ccf]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.ccf = btn.dataset.ccf;
      document.querySelectorAll("[data-ccf]").forEach((b) => {
        const on = b === btn;
        b.classList.toggle("is-on", on);
        b.setAttribute("aria-pressed", String(on));
      });
      renderConfs();
    });
  });
  const bindToggle = (id, key) => {
    const btn = $(id);
    btn.addEventListener("click", () => {
      state[key] = !state[key];
      btn.classList.toggle("is-on", state[key]);
      btn.setAttribute("aria-pressed", String(state[key]));
      renderConfs();
    });
  };
  bindToggle("#star-toggle", "starOnly");
  bindToggle("#upcoming-toggle", "upcomingOnly");
  $("#conf-search").addEventListener("input", (e) => { state.query = e.target.value; renderConfs(); });
  $("#conf-grid").addEventListener("click", (e) => {
    if (e.target.closest(".conf-link")) return; // 官网外链直接跳转，不开弹窗
    const card = e.target.closest("[data-conf]");
    if (card) openConf(card.dataset.conf);
  });
  $("#conf-grid").addEventListener("keydown", (e) => {
    if ((e.key === "Enter" || e.key === " ") && e.target.matches("[data-conf]")) {
      e.preventDefault();
      openConf(e.target.dataset.conf);
    }
  });
  $("#export-ics").addEventListener("click", () => downloadICS(buildICS(state.data.conferences), "hpc-deadlines.ics"));
}

const VIEWS = ["conferences", "journals", "note"];
function showView(name) {
  if (!VIEWS.includes(name)) name = "conferences";
  document.querySelectorAll("[data-view-panel]").forEach((p) => { p.hidden = p.dataset.viewPanel !== name; });
  document.querySelectorAll(".nav__link[data-view]").forEach((a) => {
    if (a.dataset.view === name) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
  window.scrollTo(0, 0);
  history.replaceState(null, "", "#" + name);
}

async function init() {
  const res = await fetch("data.json");
  state.data = await res.json();
  const synced = (state.data.upstream.synced_at || "").slice(0, 10);
  $("#sync-line").innerHTML = `数据来源 ccf-deadlines（MIT）${synced ? " · 同步于&nbsp;" + synced : ""}`;
  renderHead();
  renderConfs();
  renderJournals();
  bindFilters();
  document.querySelectorAll("[data-view]").forEach((el) => {
    el.addEventListener("click", (e) => { e.preventDefault(); showView(el.dataset.view); });
  });
  window.addEventListener("hashchange", () => showView(location.hash.slice(1)));
  showView(location.hash.slice(1) || "conferences");
  const dlg = $("#conf-dialog");
  dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
  setInterval(tick, 1000);
  setInterval(tickHour, 60000);
  tickHour();
}

init();