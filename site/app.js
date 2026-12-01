import { deadlineToUTC, beijingString, editionEvents, nextDeadline, filterConfs, latestEdition, buildICS } from "./logic.js";

const state = { data: null, ccf: "all", starOnly: false, upcomingOnly: false, query: "" };
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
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
function fmtCountdown(ms) {
  if (ms <= 0) return "00:00:00";
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return d > 0 ? `${d} 天 ${p2(h)}:${p2(m)}:${p2(sec)}` : `${p2(h)}:${p2(m)}:${p2(sec)}`;
}
// 卡片用分钟粒度：避免每秒刷新被读作无暂停的循环，也降低阅读时的视觉噪声
function fmtCountdownMin(ms) {
  if (ms <= 0) return "已截稿";
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  return d > 0 ? `${d} 天 ${p2(h)}:${p2(m)}` : `${p2(h)}:${p2(m)}`;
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

function confCard(conf, next, now, wide) {
  const ed = next ? next.edition : latestEdition(conf);
  const events = cardEvents(ed);
  const year = `'${String(ed.year).slice(2)}`;
  const site = ed.link ? `<a class="link conf-card__site" href="${esc(ed.link)}" target="_blank" rel="noopener">官网</a>` : "";
  const count = next
    ? `<div class="countdown"><span class="countdown__num mono" data-countdown-min="${next.event.date.toISOString()}">${fmtCountdownMin(next.event.date - now)}</span><span class="countdown__label">距${next.event.label}</span></div>`
    : `<div class="countdown countdown--past"><span class="countdown__num">本届已截稿</span><span class="countdown__label">数据中最近一届 ${year}</span></div>`;
  const others = conf.editions.filter((e) => e.id !== ed.id).sort((a, b) => b.year - a.year);
  const history = others.length
    ? `<button class="expand" type="button" aria-expanded="false">历届 ${others.length} 届</button>
       <div class="history" hidden>${others.map((o) => `
         <div class="history__ed">
           <span class="history__year mono">'${String(o.year).slice(2)}</span>
           ${o.link ? `<a class="link" href="${esc(o.link)}" target="_blank" rel="noopener">官网</a>` : ""}
           <span class="history__dl mono">${cardEvents(o).map((ev) => `${ev.label} ${ev.raw.slice(0, 10)}`).join(" · ") || "无截稿数据"}</span>
         </div>`).join("")}
       </div>`
    : "";
  return `<article class="card conf-card ${wide ? "span-6" : "span-4"}" data-id="${conf.id}">
    <div class="conf-card__head">${badge(conf.ccf)}${starEl(conf.star)}<h3>${esc(conf.title)} <span class="year">${year}</span></h3>${site}</div>
    <p class="conf-card__desc">${esc(conf.description)}</p>
    ${count}
    <ul class="deadlines">${events.map((ev) => deadlineLi(ev, now)).join("")}</ul>
    <div class="conf-card__foot"><p class="conf-card__meta">${esc(ed.date)}${ed.place ? " · " + esc(ed.place) : ""}</p>${history}</div>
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

function renderHero() {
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
  const focal = all[0];
  const body = $("#hero-win-body");
  const note = $(".hd-note");
  if (!focal) {
    body.innerHTML = '<div class="hd-focal"><div class="hd-focal__head"><b>暂无未来截稿</b></div><p class="hd-empty">下届 CFP 发布后自动更新。</p></div>';
    return;
  }
  const f = focal;
  const focalEvs = cardEvents(f.ed);
  body.innerHTML = `
    <div class="hd-focal">
      <div class="hd-focal__head"><b>${esc(f.conf.title)} '${String(f.ed.year).slice(2)}</b><span class="hd-chip hd-chip--${f.conf.ccf.toLowerCase()}">CCF ${f.conf.ccf}</span>${f.conf.star ? '<span class="hd-star">★</span>' : ""}</div>
      <div class="hd-count"><span class="hd-count__num mono" data-countdown="${f.ev.date.toISOString()}">${fmtCountdown(f.ev.date - now)}</span><span class="hd-count__label">距${f.ev.label}</span></div>
      ${focalEvs.map((ev) => `<div class="hd-dl"><span>${ev.label.replace("截稿", "")}</span><span class="hd-mono">${fmtAoE(ev.raw)}</span><span class="hd-mono hd-bj">${fmtBJ(ev.date, ev.raw)}</span></div>`).join("")}
    </div>
    <div class="hd-rows">
      ${all.slice(1, 4).map(({ conf, ed, ev }) => `<div class="hd-row"><b>${esc(conf.title)} '${String(ed.year).slice(2)}</b><span>${ev.label}</span><span class="hd-mono">${fmtBJ(ev.date, ev.raw)}</span><span class="hd-chip hd-chip--${conf.ccf.toLowerCase()}">${conf.ccf}</span></div>`).join("")}
    </div>`;
  const days = Math.floor((f.ev.date - now) / 86400000);
  note.innerHTML = `
    <div class="hd-note__row"><h5>最近截稿</h5><span class="hd-chip" data-step data-step-at="3">${days <= 0 ? "今天" : days + " 天后"}</span></div>
    <div class="hd-note__line" data-step><i>▸</i><span><b>${esc(f.conf.title)} '${String(f.ed.year).slice(2)}</b> ${f.ev.label}</span></div>
    <div class="hd-note__line" data-step><i>✓</i><span>${fmtBJ(f.ev.date, f.ev.raw)}</span></div>
    <div class="hd-note__line" data-step><i>✓</i><span>AoE <b>${f.ev.raw.slice(0, 16)}</b></span></div>`;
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
  if (expired) { renderConfs(); renderHero(); }
}
function tickMin() {
  const now = new Date();
  document.querySelectorAll("[data-countdown-min]").forEach((el) => {
    const ms = new Date(el.dataset.countdownMin) - now;
    el.textContent = reduceMotion ? (ms <= 0 ? "已截稿" : `${Math.floor(ms / 86400000)} 天`) : fmtCountdownMin(ms);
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
    const btn = e.target.closest(".expand");
    if (!btn) return;
    const hist = btn.nextElementSibling;
    const open = hist.hidden;
    hist.hidden = !open;
    btn.setAttribute("aria-expanded", String(open));
  });
  $("#export-ics").addEventListener("click", () => {
    const ics = buildICS(state.data.conferences);
    const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "hpc-deadlines.ics";
    a.click();
    URL.revokeObjectURL(url);
  });
}

async function init() {
  const res = await fetch("data.json");
  state.data = await res.json();
  const synced = (state.data.upstream.synced_at || "").slice(0, 10);
  $("#sync-line").innerHTML = `数据来源 ccf-deadlines（MIT）${synced ? " · 同步于&nbsp;" + synced : ""}`;
  renderHero();
  renderConfs();
  renderJournals();
  bindFilters();
  setInterval(tick, 1000);
  setInterval(tickMin, 10000);
}

init();