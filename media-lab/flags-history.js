const DATA_URL = "https://n8n.tritonai.ucsd.edu/webhook/media-lab-flags";
const FETCH_TIMEOUT_MS = 15000;
const REFRESH_MS = 10 * 60 * 1000;
const STALE_AFTER_MS = 3 * 60 * 60 * 1000;

let all = [];
let query = "";
let scope = "unflagged";

function parseDate(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"]/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"
  }[c]));
}

function dayLabel(value) {
  const date = parseDate(value);
  return date
    ? date.toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" })
    : "&mdash;";
}

function kpi(value, label) {
  return `<div class="kpi"><div class="v">${esc(value)}</div><div class="l">${esc(label)}</div></div>`;
}

function showBanner(text) {
  const banner = document.getElementById("banner");
  banner.textContent = text;
  banner.classList.add("show");
}

function hideBanner() {
  document.getElementById("banner").classList.remove("show");
}

function isValid(data) {
  return data && typeof data === "object" && !data.error &&
         Array.isArray(data.history) && data.counts && typeof data.counts === "object" &&
         parseDate(data.generated_at);
}

function matches(item) {
  if (scope === "unflagged" && item.flagged) return false;
  if (!query) return true;
  return `${item.name} ${item.type}`.toLowerCase().includes(query);
}

function renderTable(rows) {
  const host = document.getElementById("table");
  if (!rows.length) {
    host.innerHTML = query
      ? `<div class="empty">No resources match &ldquo;${esc(query)}&rdquo; in this view.</div>`
      : `<div class="empty">No unflagged resources with review-flag history yet.</div>`;
    return;
  }
  let html = `<table>
    <thead><tr>
      <th>Resource</th><th>Type</th>
      <th class="num">Sets</th><th class="num">Clears</th>
      <th>Last flagged</th><th>Last cleared</th>
    </tr></thead>
    <tbody>`;
  for (const item of rows) {
    const badge = item.flagged ? `<span class="flagbadge">Flagged now</span>` : "";
    html += `<tr>
      <td>${esc(item.name)}${badge}</td>
      <td class="type">${esc(item.type)}</td>
      <td class="num">${esc(item.sets)}</td>
      <td class="num">${esc(item.clears)}</td>
      <td>${dayLabel(item.last_set)}</td>
      <td>${dayLabel(item.last_clear)}</td>
    </tr>`;
  }
  host.innerHTML = html + `</tbody></table>`;
}

function apply() {
  const rows = all.filter(matches);
  document.getElementById("count").textContent = all.length
    ? `${rows.length} of ${all.length} resources`
    : "";
  renderTable(rows);
}

function render(data) {
  all = data.history;
  const unflagged = all.filter(item => !item.flagged).length;
  document.getElementById("subtitle").textContent =
    `Media Lab Equipment Checkout · snapshot ${data.generated}`;
  document.getElementById("kpis").innerHTML =
    kpi(all.length, "Resources with flag history") +
    kpi(unflagged, "History, not currently flagged") +
    kpi(data.counts.flagged, "Currently flagged");
  apply();
  document.getElementById("foot").textContent =
    "Resource and flag state only. No patron or staff names, no note text. " +
    "Deltas every 2 hours on weekdays, 8am-5pm Pacific.";
}

async function fetchSnapshot() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const resp = await fetch(DATA_URL, { signal: controller.signal });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = await resp.json();
    if (data && data.error) throw new Error(data.error);
    if (!isValid(data)) throw new Error("history data not available yet");
    hideBanner();
    render(data);
    const age = Date.now() - parseDate(data.generated_at).getTime();
    if (age > STALE_AFTER_MS) {
      showBanner("This snapshot is stale. Pulls run every 2 hours on weekdays, 8am-5pm Pacific.");
    }
  } catch (err) {
    showBanner(`Flags feed unreachable (${err.message}). Pulls run every 2 hours on weekdays, 8am-5pm Pacific.`);
  } finally {
    clearTimeout(timer);
  }
}

document.getElementById("search").addEventListener("input", event => {
  query = event.target.value.trim().toLowerCase();
  apply();
});

const scopeUnflagged = document.getElementById("scope-unflagged");
const scopeAll = document.getElementById("scope-all");
function setScope(next) {
  scope = next;
  scopeUnflagged.classList.toggle("active", next === "unflagged");
  scopeUnflagged.setAttribute("aria-pressed", String(next === "unflagged"));
  scopeAll.classList.toggle("active", next === "all");
  scopeAll.setAttribute("aria-pressed", String(next === "all"));
  apply();
}
scopeUnflagged.addEventListener("click", () => setScope("unflagged"));
scopeAll.addEventListener("click", () => setScope("all"));

fetchSnapshot();
setInterval(() => {
  if (!document.hidden) fetchSnapshot();
}, REFRESH_MS);
