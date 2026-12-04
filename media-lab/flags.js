const DATA_URL = "https://n8n.tritonai.ucsd.edu/webhook/media-lab-flags";
const FETCH_TIMEOUT_MS = 15000;
const REFRESH_MS = 10 * 60 * 1000;
const STALE_AFTER_MS = 3 * 60 * 60 * 1000;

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

function shortWhen(date) {
  return date.toLocaleString([], {
    month: "short", day: "numeric", hour: "numeric", minute: "2-digit"
  });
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
         Array.isArray(data.items) && data.counts && typeof data.counts === "object" &&
         parseDate(data.generated_at);
}

function renderItems(items) {
  const host = document.getElementById("items");
  if (!items.length) {
    host.innerHTML = `<div class="empty">No items are currently flagged for review.</div>`;
    return;
  }
  let html = `<table>
    <thead><tr><th>Resource</th><th>Type</th><th>Barcode</th><th>Flagged</th></tr></thead>
    <tbody>`;
  for (const item of items) {
    const flaggedAt = parseDate(item.flagged_at);
    const out = item.checked_out ? `<span class="out">Checked out</span>` : "";
    html += `<tr>
      <td>${esc(item.name)}${out}</td>
      <td class="type">${esc(item.type)}</td>
      <td>${esc(item.barcode)}</td>
      <td>${flaggedAt ? esc(shortWhen(flaggedAt)) : "&mdash;"}</td>
    </tr>`;
  }
  host.innerHTML = html + `</tbody></table>`;
}

function renderEvents(events, firstSnapshot) {
  const host = document.getElementById("events");
  if (firstSnapshot) {
    host.innerHTML = `<div class="empty">Baseline snapshot taken; changes will appear here from the next pull on.</div>`;
    return;
  }
  if (!events.length) {
    host.innerHTML = `<div class="empty">No flag changes since the feed started tracking.</div>`;
    return;
  }
  let html = "";
  for (const event of events) {
    const at = parseDate(event.at);
    const kind = event.type === "flag-set" ? "set" : "clear";
    const label = event.type === "flag-set" ? "Flagged" : "Cleared";
    const type = event.resource_type ? ` <span class="type">(${esc(event.resource_type)})</span>` : "";
    html += `<div class="event">
      <span class="badge ${kind}">${label}</span>
      <span>${esc(event.resource)}${type}</span>
      <span class="when">${at ? esc(shortWhen(at)) : ""}</span>
    </div>`;
  }
  host.innerHTML = html;
}

function render(data) {
  document.getElementById("subtitle").textContent =
    `Media Lab Equipment Checkout · snapshot ${data.generated}`;
  document.getElementById("kpis").innerHTML =
    kpi(data.counts.flagged, "Currently flagged") +
    kpi(data.counts.checked_out, "Flagged and checked out") +
    kpi(data.counts.changed_since_last, "Changes in last pull");
  renderItems(data.items);
  renderEvents(data.recent, data.first_snapshot);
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
    if (!isValid(data)) throw new Error("unexpected feed shape");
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

fetchSnapshot();
setInterval(() => {
  if (!document.hidden) fetchSnapshot();
}, REFRESH_MS);
