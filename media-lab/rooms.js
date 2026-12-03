const DATA_URL = "https://n8n.tritonai.ucsd.edu/webhook/media-lab-room-reservations";
const FETCH_TIMEOUT_MS = 15000;
const STALE_AFTER_MINUTES = 25;

function esc(value) {
  return String(value == null ? "" : value).replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));
}

function parseDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function timeLabel(date) {
  return date.toLocaleTimeString([], {hour: "numeric", minute: "2-digit"});
}

function timeRange(start, end) {
  const startFormat = start.getMinutes() ? {hour: "numeric", minute: "2-digit"}
                                       : {hour: "numeric"};
  const endFormat = end.getMinutes() ? {hour: "numeric", minute: "2-digit"}
                                     : {hour: "numeric"};
  return `${start.toLocaleTimeString([], startFormat)}-${end.toLocaleTimeString([], endFormat)}`;
}

function nextFreeLabel(reservations, windowEnd) {
  const overruns = reservations.filter(reservation => {
    const end = parseDate(reservation.actual_end);
    return end && end > windowEnd;
  });
  if (!overruns.length) return "";
  const nextFree = overruns.reduce((latest, reservation) => {
    const end = parseDate(reservation.actual_end);
    return end && end > latest ? end : latest;
  }, new Date(0));
  return `Free @ ${timeLabel(nextFree)}`;
}

function reservationRuns(room, hours) {
  const runs = [];
  let current = null;
  for (let index = 0; index < hours.length; index++) {
    const hourStart = parseDate(hours[index].start);
    const hourEnd = parseDate(hours[index].end);
    const matches = room.reservations.filter(reservation => {
      const start = parseDate(reservation.start);
      const end = parseDate(reservation.end);
      return start && end && start < hourEnd && end > hourStart;
    });
    const selected = matches.sort((a, b) =>
      parseDate(a.start) - parseDate(b.start) || parseDate(a.end) - parseDate(b.end)
    )[0] || null;
    if (current && current.reservation === selected) {
      current.end = index + 1;
    } else {
      if (current) runs.push(current);
      current = {reservation: selected, start: index, end: index + 1};
    }
  }
  if (current) runs.push(current);
  return runs;
}

function isValid(data) {
  return data && typeof data === "object" && Array.isArray(data.hours) &&
         Array.isArray(data.groups) && data.labels && typeof data.labels === "object";
}

function render(data) {
  const labels = data.labels;
  document.title = labels.title || "MTL Room Reservations";
  document.getElementById("title").textContent = labels.title || "";
  document.getElementById("subtitle").textContent = labels.subtitle || "";
  document.getElementById("foot").textContent = labels.foot || "";

  const hoursHost = document.getElementById("hours");
  hoursHost.innerHTML = '<th class="room-col" scope="col">Room</th>';
  for (const hour of data.hours) {
    const cell = document.createElement("th");
    cell.scope = "col";
    cell.textContent = hour.label;
    hoursHost.appendChild(cell);
  }

  const windowEnd = parseDate(data.window_end);
  const body = document.getElementById("body");
  body.textContent = "";
  for (const group of data.groups) {
    const groupRow = document.createElement("tr");
    groupRow.className = "group-row";
    const groupCell = document.createElement("th");
    groupCell.colSpan = data.hours.length + 1;
    groupCell.textContent = group.heading;
    groupRow.appendChild(groupCell);
    body.appendChild(groupRow);

    for (const room of group.rooms) {
      const row = document.createElement("tr");
      const isLastHour = room.reservations.some(reservation => {
        const start = parseDate(reservation.actual_start);
        return start && start >= new Date(windowEnd.getTime() - 3600000);
      });
      if (isLastHour) row.className = "last-hour";

      const roomCell = document.createElement("td");
      roomCell.className = "room-name";
      roomCell.textContent = room.name;
      row.appendChild(roomCell);

      room.reservations.sort((a, b) =>
        parseDate(a.start) - parseDate(b.start) || parseDate(a.end) - parseDate(b.end));
      const order = new Map(room.reservations.map((reservation, index) => [reservation, index]));
      const badge = nextFreeLabel(room.reservations, windowEnd);
      const runs = reservationRuns(room, data.hours);
      const lastRun = runs[runs.length - 1];

      for (const run of runs) {
        const cell = document.createElement("td");
        if (!run.reservation) {
          for (let hour = run.start; hour < run.end; hour++) {
            const freeCell = document.createElement("td");
            freeCell.className = "free";
            row.appendChild(freeCell);
          }
          continue;
        }

        const colspan = run.end - run.start;
        if (colspan > 1) cell.colSpan = colspan;
        const colorIndex = Math.min(order.get(run.reservation) + 1, 6);
        let className = colorIndex === 1 ? "busy" : `busy busy-${colorIndex}`;
        if (run === lastRun && badge) {
          className += " with-badge";
          if (colspan <= 2) className += " short";
        }
        cell.className = className;

        const text = document.createElement("span");
        text.className = "reservation";
        const id = document.createElement("span");
        id.textContent = run.reservation.id;
        text.appendChild(id);
        text.insertAdjacentHTML("beforeend", '<span class="bullet">•</span>');
        const range = parseDate(run.reservation.actual_start);
        const rangeEnd = parseDate(run.reservation.actual_end);
        if (range && rangeEnd) {
          text.appendChild(document.createTextNode(timeRange(range, rangeEnd)));
        }
        cell.appendChild(text);
        if (run === lastRun && badge) {
          const badgeCell = document.createElement("span");
          badgeCell.className = "next-free";
          badgeCell.textContent = badge;
          cell.appendChild(badgeCell);
        }
        row.appendChild(cell);
      }
      body.appendChild(row);
    }
  }
}

function updateBanner(message, data) {
  const banner = document.getElementById("banner");
  let text = "";
  if (message && !data) {
    text = `Live feed unavailable (${message}). Retrying…`;
  } else if (message) {
    text = "Can't reach the live feed right now. Showing the last loaded data. Retrying…";
  } else if (data && data.generated_at) {
    const age = (Date.now() - Date.parse(data.generated_at)) / 60000;
    if (age > STALE_AFTER_MINUTES) {
      text = `Data may be out of date: last updated ${Math.round(age)} minutes ago.`;
    }
  }
  banner.textContent = text;
  banner.classList.toggle("show", Boolean(text));
}

async function refresh() {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(DATA_URL, {cache: "no-store", signal: controller.signal,
                                            credentials: "omit", referrerPolicy: "no-referrer"});
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    if (!isValid(data)) throw new Error("unexpected data");
    render(data);
    updateBanner(null, data);
  } catch (error) {
    updateBanner(error.name === "AbortError" ? "timed out" : error.message, null);
  } finally {
    clearTimeout(timeout);
  }
}

refresh();
setInterval(refresh, 5 * 60 * 1000);
