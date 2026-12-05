const DATA_URL = "https://n8n.tritonai.ucsd.edu/webhook/media-lab-flags";
const FETCH_TIMEOUT_MS = 15000;
const REFRESH_MS = 10 * 60 * 1000;
const STALE_AFTER_MS = 3 * 60 * 60 * 1000;

let groups = [];
let itemsByOid = {};
let query = "";
let selectedType = null;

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
         Array.isArray(data.items) && Array.isArray(data.history) &&
         data.counts && typeof data.counts === "object" &&
         parseDate(data.generated_at);
}

function buildGroups(data) {
  itemsByOid = Object.fromEntries(data.items.map(item => [String(item.oid), item]));
  const map = new Map();
  for (const item of data.history) {
    const type = item.type || "Other";
    if (!map.has(type)) map.set(type, { type, items: [] });
    map.get(type).items.push(item);
  }
  groups = Array.from(map.values(), group => {
    const flagged = group.items.filter(item => item.flagged).length;
    const events = group.items.reduce((sum, item) => sum + ((item.sets || 0) + (item.clears || 0)), 0);
    return { ...group, flagged, events };
  }).sort((a, b) =>
    b.flagged - a.flagged ||
    b.events - a.events ||
    a.type.localeCompare(b.type));
}

function matchesType(group) {
  if (!query) return true;
  if (group.type.toLowerCase().includes(query)) return true;
  return group.items.some(item => String(item.name || "").toLowerCase().includes(query));
}

function renderTypeList() {
  const host = document.getElementById("type-list");
  const clear = document.getElementById("type-clear");
  clear.style.display = query ? "flex" : "none";
  const matches = groups.filter(matchesType);
  host.innerHTML = matches.map(group =>
    `<div class="type-row${group.type === selectedType ? " sel" : ""}"
          data-type="${esc(group.type)}">
      <span>${esc(group.type)}</span>
      <span class="type-meta">${group.items.length} units, ${group.flagged} flagged</span>
    </div>`).join("") ||
    `<div class="note">No matching resource types.</div>`;
}

function eventRow(event) {
  return `<li>
    <span class="ev-t">${esc(event.t || "")}</span>
    <span class='badge ${event.type === "flag-set" ? "open" : "clear"}'>${event.type === "flag-set" ? "flag set" : "cleared"}</span>
  </li>`;
}

function renderTypeDetail(data) {
  const host = document.getElementById("type-detail");
  const group = groups.find(g => g.type === selectedType);
  if (!group) {
    host.innerHTML = "";
    return;
  }
  const openItems = group.items.filter(item => item.flagged);
  let html = "<h3>Currently flagged</h3>";
  html += openItems.length
    ? `<table>
        <thead><tr><th>Resource</th><th>Flagged</th><th>Status</th></tr></thead>
        <tbody>${openItems.map(item => {
          const flaggedAt = parseDate(item.flagged_at || itemsByOid[String(item.oid)]?.flagged_at);
          const checkedOut = itemsByOid[String(item.oid)]?.checked_out
            ? `<span class="out">Checked out</span>` : "";
          return `<tr><td>${esc(item.name)}${checkedOut}</td>
            <td>${flaggedAt ? esc(shortWhen(flaggedAt)) : "&mdash;"}</td>
            <td><span class="badge open">flagged</span></td></tr>`;
        }).join("")}</tbody></table>`
    : `<div class="note">No items currently flagged.</div>`;
  html += "<h3>Tag / clear log</h3>";
  html += group.items.map(item => {
    const open = Boolean(item.flagged);
    const events = Array.isArray(item.events) && item.events.length
      ? item.events
      : null;
    let body = "";
    if (!events) {
      body = `<ul class="ev-list">
        <li><span class="ev-t">${esc(item.last_set || "")}</span>
          <span class='badge ${open ? "open" : "clear"}'>${open ? "flag set" : "cleared"}</span>
        </li>
      </ul>`;
    } else {
      const ordered = events.map((event, idx) => ({ event, inactive: !(idx === 0 && open) }));
      const active = open ? ordered.slice(0, 1) : [];
      const inactive = open ? ordered.slice(1) : ordered;
      const row = o => `<li>
        <span class="ev-t">${esc(o.event.t || "")}</span>
        <span class='badge ${o.event.type === "flag-set" ? "open" : "clear"}'>${o.event.type === "flag-set" ? "flag set" : "cleared"}</span>
      </li>`;
      body = `<ul class="ev-list">${active.map(row).join("")}</ul>`;
      if (inactive.length) {
        body += `<div class="ev-inactive"><ul class="ev-list">${inactive.map(row).join("")}</ul></div>`;
      }
    }
    return `<div class="res-block${open ? "" : " inactive"}">
      <div class="res-head">${esc(item.name)}
        <span class='badge ${open ? "open" : "clear"}'>${open ? "flagged" : "clear"}</span>
      </div>
      ${body}
    </div>`;
  }).join("");
  host.innerHTML = html;
}

function render(data) {
  buildGroups(data);
  if (!selectedType || !groups.some(group => group.type === selectedType)) {
    selectedType = groups[0]?.type || null;
  }
  renderTypeList();
  renderTypeDetail(data);
  document.getElementById("foot").textContent =
    `Generated ${data.generated} from WebCheckout wcoLog flag events (read-only pull).`;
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
    if (age > STALE_AFTER_MS) showBanner("This snapshot is stale.");
  } catch (err) {
    showBanner(`Flags feed unreachable (${err.message}).`);
  } finally {
    clearTimeout(timer);
  }
}

document.getElementById("type-search").addEventListener("input", event => {
  query = event.target.value.trim().toLowerCase();
  renderTypeList();
});

document.getElementById("type-clear").addEventListener("click", () => {
  query = "";
  const search = document.getElementById("type-search");
  search.value = "";
  search.focus();
  renderTypeList();
});

document.getElementById("type-list").addEventListener("click", event => {
  const row = event.target.closest(".type-row");
  if (!row) return;
  selectedType = row.getAttribute("data-type");
  renderTypeList();
  renderTypeDetail();
});

fetchSnapshot();
setInterval(() => {
  if (!document.hidden) fetchSnapshot();
}, REFRESH_MS);
