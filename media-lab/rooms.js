const DATA_URL = "https://n8n.tritonai.ucsd.edu/webhook/media-lab-room-reservations";
const FETCH_TIMEOUT_MS = 15000;
const STALE_AFTER_MINUTES = 25;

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

function latestOverrunReservation(reservations) {
  return reservations.reduce((latest, reservation) => {
    const end = parseDate(reservation.actual_end);
    const latestEnd = latest ? parseDate(latest.actual_end) : null;
    return end && (!latestEnd || end > latestEnd) ? reservation : latest;
  }, null);
}

function isValid(data) {
  return data && typeof data === "object" && Array.isArray(data.hours) &&
         Array.isArray(data.groups) && data.labels && typeof data.labels === "object" &&
         parseDate(data.window_start) && parseDate(data.window_end);
}

function hourLabelPosition(date, windowStart, windowEnd) {
  return (date.getTime() - windowStart.getTime()) / (windowEnd.getTime() - windowStart.getTime()) * 100;
}

function statusTooltip(room) {
  const statuses = [];
  if (room.offline) statuses.push("Offline");
  if (room.flagged) statuses.push("Flagged for review");
  if (!statuses.length) return "";
  let text = `Status: ${statuses.join(", ")}`;
  if (room.flag_note) text += `\nNote: ${room.flag_note}`;
  return text;
}

function buildBlock(reservation, colorIndex, windowStart, windowEnd, showBadge) {
  const start = parseDate(reservation.actual_start);
  const end = parseDate(reservation.actual_end);
  if (!start || !end) return null;

  const visibleStart = Math.max(start.getTime(), windowStart.getTime());
  const visibleEnd = Math.min(end.getTime(), windowEnd.getTime());
  if (visibleEnd <= visibleStart) return null;

  const span = windowEnd.getTime() - windowStart.getTime();
  const left = (visibleStart - windowStart.getTime()) / span * 100;
  const width = (visibleEnd - visibleStart) / span * 100;

  const block = document.createElement("div");
  block.className = "block " + (colorIndex === 1 ? "busy" : `busy busy-${colorIndex}`);
  if (showBadge) block.className += " with-badge";
  block.style.left = `${left}%`;
  block.style.width = `${width}%`;

  const text = document.createElement("span");
  text.className = "reservation";
  const id = document.createElement("span");
  id.textContent = reservation.id;
  text.appendChild(id);
  text.insertAdjacentHTML("beforeend", '<span class="bullet">•</span>');
  text.appendChild(document.createTextNode(timeRange(start, end)));
  block.appendChild(text);
  block.title = text.textContent || "";
  return block;
}

function render(data) {
  const labels = data.labels;
  document.title = labels.title || "MTL Room Reservations";
  document.getElementById("title").textContent = labels.title || "";
  document.getElementById("subtitle").textContent = labels.subtitle || "";
  document.getElementById("foot").textContent = labels.foot || "";

  const windowStart = parseDate(data.window_start);
  const windowEnd = parseDate(data.window_end);
  const hoursHost = document.getElementById("hours");
  hoursHost.textContent = "";
  for (const hour of data.hours) {
    const start = parseDate(hour.start);
    if (!start) continue;
    const left = hourLabelPosition(start, windowStart, windowEnd);
    const label = document.createElement("span");
    label.className = "hour-label";
    label.style.left = `${left}%`;
    label.style.transform = "none";
    label.textContent = hour.label;
    hoursHost.appendChild(label);
  }

  const body = document.getElementById("body");
  body.textContent = "";
  for (const group of data.groups) {
    const groupRow = document.createElement("div");
    groupRow.className = "group-row";
    groupRow.textContent = group.heading;
    body.appendChild(groupRow);

    for (const room of group.rooms) {
      const row = document.createElement("div");
      row.className = "row";
      if (room.offline) row.classList.add("offline");
      else if (room.flagged) row.classList.add("flagged");
      const roomCell = document.createElement("div");
      roomCell.className = "room-name";
      roomCell.textContent = room.name;
      const status = statusTooltip(room);
      if (status) {
        const icon = document.createElement("span");
        icon.className = "status-icon";
        icon.textContent = "i";
        icon.title = status;
        icon.setAttribute("aria-label", status);
        roomCell.appendChild(icon);
      }
      row.appendChild(roomCell);

      const timelineCell = document.createElement("div");
      timelineCell.className = "timeline-cell";
      const timeline = document.createElement("div");
      timeline.className = "timeline";
      timelineCell.appendChild(timeline);
      row.appendChild(timelineCell);

      room.reservations.sort((a, b) =>
        parseDate(a.start) - parseDate(b.start) || parseDate(a.end) - parseDate(b.end));
      const order = new Map(room.reservations.map((reservation, index) => [reservation, index]));
      const badge = nextFreeLabel(room.reservations, windowEnd);
      const badgeReservation = latestOverrunReservation(room.reservations);

      room.reservations.forEach((reservation, index) => {
        const colorIndex = Math.min(order.get(reservation) + 1, 6);
        const block = buildBlock(reservation, colorIndex, windowStart, windowEnd,
                                 badge && reservation === badgeReservation);
        if (block) timeline.appendChild(block);
      });

      if (badge) {
        const badgeCell = document.createElement("span");
        badgeCell.className = "next-free";
        badgeCell.textContent = badge;
        timeline.appendChild(badgeCell);
      }

      if (room.offline || room.flagged) {
        const note = document.createElement("span");
        note.className = "unavailable-note";
        note.textContent = "Not available: Requires Service";
        timeline.appendChild(note);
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
