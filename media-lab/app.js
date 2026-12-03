"use strict";

const DATA_URL = "https://n8n.tritonai.ucsd.edu/webhook/media-lab-availability";
const POLL_SECONDS = 300;            // regular-hours fallback poll interval
const OFF_HOURS_POLL_SECONDS = 3600; // match the throttled off-hours pull
const SNAPSHOT_EVERY_SECONDS = 600;  // n8n rebuilds the snapshot every 10 min
const OFF_HOURS_SNAPSHOT_SECONDS = 3600;
const SNAPSHOT_GRACE_SECONDS = 60;   // give the run time to finish
const MAX_BACKOFF_SECONDS = 900;     // cap retry delay after repeated failures
const FETCH_TIMEOUT_MS = 15000;
const BANDS = new Set(["green", "yellow", "orange", "red"]);
const REGULAR_STALE_MINUTES = 25; // > 2 missed 10-minute runs
const OFF_HOURS_STALE_MINUTES = 70; // > 1 missed hourly run

let lastData = null;
let lastOkAt = null;
let failures = 0;
let timer = null;

function esc(s) {
  return String(s).replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));
}
function num(v) { const n = Number(v); return Number.isFinite(n) ? n : 0; }
function band(v) { return BANDS.has(v) ? v : "red"; }
function pct(v) { return Math.min(100, Math.max(0, num(v))); }

function tileHTML(t, labels, windowEndShort) {
  const mainRaw = String(labels.main_label || labels.lookahead_label || "")
    .replace("{free}", num(t.lookahead_free))
    .replace("{total}", num(t.total))
    .replace("{window_end_short}", windowEndShort);
  const mainParts = esc(mainRaw).match(/^([0-9/]+) (.*)$/);
  const mainCount = mainParts ? mainParts[1] : esc(num(t.lookahead_free));
  const mainSuffix = mainParts ? mainParts[2] : esc(mainRaw);
  const stripRaw = String(labels.current_label || "")
    .replace("{available}", num(t.available))
    .replace("{total}", num(t.total));
  const offline = num(t.offline)
    ? ` <span class="offline">(${num(t.offline)} offline)</span>` : "";
  const auth = Array.isArray(t.auth_groups) && t.auth_groups.length
    ? `Auth: ${t.auth_groups.join(", ")}` : "";
  return `
  <div class="tile ${band(t.band)}">
    <div class="type" title="${esc(auth)}">${esc(t.type)}</div>
    <div class="count" title="${esc(mainRaw)}">${mainCount}<span> ${mainSuffix}</span></div>
    <div class="lookahead-label" title="${esc(stripRaw)}"><b>${num(t.available)}</b> / ${num(t.total)} on shelves now${offline}</div>
    <div class="lookahead">
      <div class="fill ${band(t.strip_band)}" style="width: ${pct(t.pct)}%"
           aria-label="${esc(stripRaw)}" title="${esc(stripRaw)}"></div>
    </div>
  </div>`;
}

function isValid(D) {
  return D && typeof D === "object" && D.labels && typeof D.labels === "object" &&
         Array.isArray(D.types);
}

function render(D) {
  const L = D.labels;
  const setText = (id, v) => { document.getElementById(id).textContent = v == null ? "" : String(v); };
  document.title = String(L.title || "MTL Camera Availability");
  setText("title", L.title);
  setText("subtitle", L.subtitle);
  setText("lg-green", L.legend_green);
  setText("lg-yellow", L.legend_yellow);
  setText("lg-orange", L.legend_orange);
  setText("lg-red", L.legend_red);

  const windowEndShort = esc(D.window_end_short || "");
  const sections = [
    {key: "video", title: L.video_heading},
    {key: "photo", title: L.photo_heading},
    {key: "photo_analog", title: L.analog_photo_heading},
    {key: "video_analog", title: L.analog_video_heading},
  ];
  const host = document.getElementById("sections");
  host.textContent = "";
  for (const s of sections) {
    const all = D.types.filter(t => t && t.group === s.key)
      .sort((a, b) => (num(b.checkouts) - num(a.checkouts)) || (num(a.pct) - num(b.pct)) ||
                       String(a.type).localeCompare(String(b.type)));
    if (!all.length) continue;
    const sec = document.createElement("section");
    let inner = "<h2>" + esc(s.title || "") + "</h2>";
    for (const tier of Array.isArray(D.tier_order) ? D.tier_order : []) {
      const list = all.filter(t => t.tier === tier);
      if (!list.length) continue;
      inner += '<h3 class="tier">' +
               esc((D.tier_labels || {})[tier] || tier) +
               '</h3><div class="grid">' +
               list.map(t => tileHTML(t, L, windowEndShort)).join("") +
               "</div>";
    }
    sec.innerHTML = inner;
    host.appendChild(sec);
  }
  setText("foot", L.foot);
}

// Age of the snapshot itself (needs ISO `generated_at` in the feed); falls
// back to the time of the last successful fetch when the field is absent.
function snapshotTime(D) {
  const t = D && D.generated_at ? Date.parse(D.generated_at) : NaN;
  return Number.isFinite(t) ? t : null;
}

function pacificParts() {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles",
    weekday: "short",
    hour: "numeric",
    hour12: false
  }).formatToParts(new Date());
  const get = (kind) => parts.find(part => part.type === kind)?.value || "";
  const weekday = get("weekday");
  return { weekday, hour: Number(get("hour")) % 24 };
}

function isRegularHours() {
  const { weekday, hour } = pacificParts();
  return ["Mon", "Tue", "Wed", "Thu", "Fri"].includes(weekday) &&
         hour >= 7 && hour < 18;
}

function staleAfterMinutes() {
  return isRegularHours() ? REGULAR_STALE_MINUTES : OFF_HOURS_STALE_MINUTES;
}

function snapshotIntervalSeconds() {
  return isRegularHours() ? SNAPSHOT_EVERY_SECONDS : OFF_HOURS_SNAPSHOT_SECONDS;
}

function updateBanner(errorMessage) {
  const el = document.getElementById("banner");
  let msg = "";
  const gen = snapshotTime(lastData);
  const ageMin = gen ? (Date.now() - gen) / 60000 : null;
  if (errorMessage && !lastData) {
    msg = "Live feed unavailable (" + errorMessage + "). Retrying…";
  } else if (errorMessage) {
    const when = new Date(gen || lastOkAt).toLocaleTimeString([], {hour: "numeric", minute: "2-digit"});
    msg = "Can't reach the live feed right now. Showing data from " + when + ". Retrying…";
  } else if (ageMin !== null && ageMin > staleAfterMinutes()) {
    msg = "Data may be out of date: last updated " + Math.round(ageMin) +
          " minutes ago.";
  }
  el.textContent = msg;
  el.classList.toggle("show", Boolean(msg));
}

// Every page poll is one n8n webhook execution, so fetch once per new
// snapshot (just after it is due) instead of on a fixed short interval.
function nextPollSeconds(D) {
  const gen = snapshotTime(D);
  if (!gen) return isRegularHours() ? POLL_SECONDS : OFF_HOURS_POLL_SECONDS;
  const interval = snapshotIntervalSeconds();
  const due = (gen - Date.now()) / 1000 + interval + SNAPSHOT_GRACE_SECONDS;
  return due < 30
    ? (isRegularHours() ? POLL_SECONDS : OFF_HOURS_POLL_SECONDS)
    : Math.min(interval, due);
}

function schedule(seconds) {
  clearTimeout(timer);
  timer = setTimeout(refresh, seconds * 1000);
}

async function refresh() {
  if (document.hidden) return;   // resumes on visibilitychange
  const ctrl = new AbortController();
  const killer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(DATA_URL, {cache: "no-store", signal: ctrl.signal,
                                       credentials: "omit", referrerPolicy: "no-referrer"});
    if (!res.ok) throw new Error("HTTP " + res.status);
    const D = await res.json();
    if (!isValid(D)) throw new Error("unexpected data");
    lastData = D;
    lastOkAt = Date.now();
    failures = 0;
    render(D);
    updateBanner(null);
    schedule(nextPollSeconds(D));
  } catch (err) {
    failures += 1;
    updateBanner(err.name === "AbortError" ? "timed out" : err.message);
    schedule(isRegularHours()
      ? Math.min(MAX_BACKOFF_SECONDS, POLL_SECONDS * 2 ** (failures - 1))
      : OFF_HOURS_POLL_SECONDS);
  } finally {
    clearTimeout(killer);
  }
}

document.addEventListener("visibilitychange", () => {
  if (document.hidden) { clearTimeout(timer); return; }
  if (!lastOkAt) { refresh(); return; }
  const elapsed = (Date.now() - lastOkAt) / 1000;
  const gen = snapshotTime(lastData);
  const interval = snapshotIntervalSeconds();
  let wait;
  if (gen) {
    const due = (gen - Date.now()) / 1000 + interval + SNAPSHOT_GRACE_SECONDS;
    wait = due > 0 ? Math.min(due, interval) : Math.max(0, 60 - elapsed);
  } else {
    wait = (isRegularHours() ? POLL_SECONDS : OFF_HOURS_POLL_SECONDS) - elapsed;
  }
  if (wait <= 0) refresh();
  else { updateBanner(null); schedule(wait); }
});

refresh();
