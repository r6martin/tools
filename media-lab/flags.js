const DATA_URL = "https://n8n.tritonai.ucsd.edu/webhook/media-lab-flags";
const FETCH_TIMEOUT_MS = 15000;
const REFRESH_MS = 10 * 60 * 1000;
const STALE_AFTER_MS = 3 * 60 * 60 * 1000;

let groups = [];
let itemsByOid = {};
let query = "";
let selectedType = null;
let includeOffline = true;

const NOTE_SEED = {
  "104956144":[["2026-08-25 13:57","Need to run the firmware update on this camera"],["2026-09-23 13:28","Padma Broken: The screen is damaged."],["2026-09-23 13:43","Alize Misc; it needs a firmware update"]],
  "113645350":[["2026-08-25 14:06","Give updated contents card"]],
  "76485478":[["2026-08-26 17:17","Flag and Board Missing – Signed out to the student"]],
  "61382824":[["2026-08-27 14:23","Student said doesn't turn off"],["2026-09-23 14:58","Alize Lost: Lens cap"]],
  "92146500":[["2026-09-01 13:40","9/1/26 - JJ: See if purchased elastic lens cap works"]],
  "125611161":[["2026-09-03 15:17","9/3/26 - JJ: Charger found in Media Center"]],
  "138436877":[["2026-09-16 15:19","9/16/26 - Student said it's staticky - JJ (test)"]],
  "50103061":[["2026-09-18 14:35","The rings are grinding"],["2026-09-18 14:39","Test Test Test"]],
  "90788612":[["2026-09-18 14:40","Busted - Lev"]],
  "15056821":[["2026-09-23 10:49","Jalal J Light was not on the shelf"]],
  "32265957":[["2026-09-23 13:12","broken: this is a tester, nothing is actually broken"]],
  "90786320":[["2026-09-23 13:18","Jalal J Lost: Student retuned without baseplate or bag"]],
  "15057021":[["2026-09-23 13:28","Sahana R and Ethan K Broken: Center attachment came apart."]],
  "32281060":[["2026-09-23 13:29","Nawab Missing: hot shoe protector"]],
  "90788619":[["2026-09-23 13:29","Miranda L. LOST: tripod plate is missing. BROKEN: Bottom of tripod is separated from the top."]],
  "32281058":[["2026-09-23 13:31","Sahana R and Ethan K. Error: When doing photo, camera said Error 20 and couldn't take any pictures."]],
  "23333":[["2026-09-23 13:31","Nadia R Lost: There is no base plate or arm of tripod"]],
  "60890628":[["2026-09-23 13:32","Isabelle L Broken: Lens is shattered"]],
  "5351978":[["2026-09-23 13:35","Alize Lost: front lid of blimp is missing, student lost it."]],
  "60775749":[["2026-09-23 13:36","JJ T. lost - missing the lens cap"]],
  "11394277":[["2026-09-24 11:21","LOST: USB-C to USB-A. - Miranda L."]],
  "139018951":[["2026-09-24 12:04","Robin M: Misc: Needs to be made final kit, bag replaced"]],
  "115302033":[["2026-09-24 17:05","Jalal J Put non-circulating upon return"],["2026-09-30 16:23","Jalal J - MISC: Turn non-circulating upon return"],["2026-10-19 14:19","Jalal J MISC - Items inside kit are swapped with Kit #02. Also take non-circulating after return"],["2026-10-23 10:14","Jalal J - MISC: Make Non-circulating upon return"]],
  "11394285":[["2026-09-25 11:10","Ask Lev to check out the hard drive; having issues reading it - Padma"]],
  "93478985":[["2026-09-25 13:56","Jalal J Broken: I ordered a replacement from B&H"],["2026-10-08 16:16","Jalal J. - BROKEN: I ordered a replacement from B&H 10/8/26"]],
  "76485449":[["2026-09-25 13:58","Jalal J - Broken: Missing a screw; I ordered a replacement on B&H"],["2026-10-08 16:15","Jalal J Broken: Missing a screw; I ordered a replacement on B&H"]],
  "33344090":[["2026-09-28 15:29","Ethan Broken - Could Shoe is broken."]],
  "88930647":[["2026-09-29 11:42","Dust inside of the lens, but it is only noticeable in the lowest aperature - Aron"]],
  "125611173":[["2026-09-29 14:19","Angela T. Missing: extra sd card missing from case"],["2026-09-29 15:38","Angela T. Lost: extra sd card missing from case"]],
  "125611169":[["2026-09-29 15:36","Angela T. Missing: usb-c cable :("],["2026-09-29 15:38","Angela T. Lost: usb-c cable :("]],
  "125611171":[["2026-09-29 15:37","Angela T. Missing: usb-c cable :("],["2026-09-29 15:37","Angela T. Lost: usb-c cable :("]],
  "93541927":[["2026-09-30 11:40","Alize Broken: shutter lever not engaging, shutter does not fire as well."]],
  "77329438":[["2026-10-01 09:57","Missing: Hotshoe Adapter"],["2026-10-01 09:58","Missing: Hotshoe adapter missing - Miranda L."]],
  "1834199":[["2026-10-01 11:33","Miranda L. Missing: camera not on shelf"]],
  "61359040":[["2026-10-01 11:37","Jacob - Error: Does not turn on, tried different batteries"]],
  "105319181":[["2026-10-01 14:31","Lev K Broken: missing the switch for tungsten to daylight. Also the focus ring is coming unglued. I emailed Pro 8mm for guidance (10/1/26)"]],
  "61359276":[["2026-10-01 14:51","Robin M: Missing, not on shelf"]],
  "61359097":[["2026-10-01 15:32","Stacy Y. Lost: Camera is not on the shelf"]],
  "5372672":[["2026-10-01 16:51","Broke; dead battery? - Lev.K."]],
  "61383023":[["2026-10-02 13:05","The battery isn't charging"],["2026-10-02 13:18","The battery isn't charging beyond 50% - Padma"]],
  "1905357":[["2026-10-02 14:17","Padma. Lost- lens cap. is missing Misc Issues - S.D. Card is not reading"],["2026-10-08 13:17","Jalal J. - Error - channel 2 headphone monitor plays loud buzzing noise."],["2026-10-26 16:21","Stacy Y. Lost: the mic doesn't have a mic sleeve on it. student says she checked it out like that"]],
  "15553391":[["2026-10-02 16:22","Padma. Lost battery"],["2026-10-07 16:46","Lev: Repair: Check Battery (Condition Note: 10/7/26 - We know the battery is missing. Do not charge current student - JJ)"]],
  "61358804":[["2026-10-05 11:03","MISC; maybe swapped for 57? - NR"]],
  "28903":[["2026-10-05 14:34","Alize Broken: just needs the white tabs to attach the top part of the pole back since it came loose. 10/5/26"]],
  "64857":[["2026-10-05 16:07","Missing - When returned, Battery back plate is missing. Student said it was that way initially. - Ethan K"]],
  "64885":[["2026-10-06 14:23","Jalal J LOST - Student lost C-Stand arm and grip head; Take offline upon return"],["2026-10-08 16:15","Jalal J. - LOST: Missing arm until student replaces it"]],
  "3009838":[["2026-10-07 09:10","10/07/2026 - Nawab.M: [lost] potentially lost not sure, could not find for a comm class."]],
  "5372646":[["2026-10-07 16:25","Lev K Pulling from condition notes: \"11/18/24 - Timer doesn't work - JJ little lever next to the lens is broken - VR 8/19/26\""]],
  "2881109":[["2026-10-07 16:37","Lev K Missing Also condition note: \"eye cup is loose, no manual - VR 8/19/26\""]],
  "84675945":[["2026-10-07 16:41","Lev K Broken: flash is not working - MA 6/24/26 (from condition notes)"]],
  "58417386":[["2026-10-07 16:53","Lev K Test: Minor scratches in inner lens. May effect performance. 11 Feb 2025 RN"]],
  "95417648":[["2026-10-07 17:02","Lev K: from condition notes: shutter is difficult to advance - VR 8/27/26"]],
  "93542715":[["2026-10-07 17:04","Lev K From condition note: student came in with torn film. possibly overcranks film, so caution recommended! - gm 4.27.26 kurt's repair 8/12/25 - ihk 1/28/26"]],
  "90788613":[["2026-10-08 13:48","Vanessa R. - BROKEN: missing screws on one of the tripod legs. not safe to hold camera"],["2026-10-28 13:32","Broken - no condition notes -RM"]],
  "88460853":[["2026-10-08 15:35","Stacy Y. Lost: UV filter is not on the camera when checking it for reservation"]],
  "90788610":[["2026-10-08 16:23","Padma. Lost tray plate"]],
  "96156744":[["2026-10-09 08:55","IL - student lost multi-usb-c splitter cable"]],
  "14000707":[["2026-10-09 11:52","Padma. Error - students complained about hearing fuzzy noise."]],
  "61382777":[["2026-10-09 15:27","Alize- BROKEN: UV Filter is broken."]],
  "113645328":[["2026-10-09 16:44","Padma. Can't find the camera in the shelf :("],["2026-10-09 16:45","Padma. Lost - can't find the camera in the shelf :("]],
  "32280565":[["2026-10-12 15:14","Stacy Y. Lost: someone returned with no battery charger or battery charger cable"]],
  "101551931":[["2026-10-13 09:03","vanessa r. Missing - usb-c cable and plastic pouch"],["2026-10-26 15:03","MISSING - No wall plug for charger. Ethan K"]],
  "11545392":[["2026-10-13 09:58","Can not find in the media lab -Aron"]],
  "23164661":[["2026-10-13 10:34","Error: message comes up \"Clean lens content\" - Aron"],["2026-10-22 11:51","Rick N - ERROR: See condition note; it's offline and needs to go to Kurtz to fix Error 01"]],
  "92147939":[["2026-10-13 14:51","vanessa r. MISSING: missing bag strap"]],
  "5367380":[["2026-10-13 15:52","JJ T - Broken: lend cap stuck on the lens; student who checked out earlier did not use the camera."]],
  "90788624":[["2026-10-13 16:54","Broken: Plate release sticks and is hard to push in - RM"]],
  "119779426":[["2026-10-15 11:13","Miranda L. and Nicolette Misc Issue - Knob was over-cranked; won't loosen."]],
  "32261350":[["2026-10-15 13:11","Miranda L. Broken: the front cover is popping out; the student didn't do it."]],
  "90788629":[["2026-10-16 14:37","Jalal J MISC - overtightened tilt lock knob"]],
  "60775761":[["2026-10-16 16:56","Padma. Broken- the mike had a few tears to it."]],
  "85513955":[["2026-10-16 16:57","JJ T - BROKEN"]],
  "1277524":[["2026-10-19 10:48","Jalal Misc. Issue Needs blue flag upon return."]],
  "60931609":[["2026-10-19 10:49","Jalal Misc. Issue Needs blue flag upon return."],["2026-10-28 14:13","BROKEN - lens protector is crackedf Ethan K"]],
  "802216":[["2026-10-19 10:49","Jalal Misc. Issue Needs blue flag upon return."],["2026-10-20 09:21","Jalal misc. Blue flag upon return."],["2026-12-03 15:54","Stacy Y. Lost: student returned camera with the side ports cover gone but stated it was like that when they checked it out."]],
  "1834239":[["2026-10-19 10:49","Jalal Misc. Issue Needs blue flag upon return."]],
  "802218":[["2026-10-19 10:49","Jalal Misc. Issue Needs blue flag upon return."]],
  "1834252":[["2026-10-19 10:50","Jalal Misc. Issue Needs blue flag upon return."]],
  "3578553":[["2026-10-19 10:50","Jalal Misc. Issue Needs blue flag upon return."]],
  "2771340":[["2026-10-19 10:50","Jalal Misc. Issue Needs blue flag upon return."]],
  "3578480":[["2026-10-19 10:50","Jalal Misc. Issue Needs blue flag upon return."]],
  "33345197":[["2026-10-20 13:15","Jalal J MISSING - missing the battery charger and ac cable in bottom compartment"],["2026-10-28 13:35","Jalal J - MISSING - waiting on replacement AC charger in the mail"]],
  "61382877":[["2026-10-20 14:04","Jalal J LOST - Student reported it got stolen"]],
  "93618690":[["2026-10-21 15:02","Missing - No bag for one of the headsets Ethan K"]],
  "139018961":[["2026-10-22 08:19","Sahana - Lost: card reader missing, student says it wasn't in the bag during checkout but didn't realize until they got home"]],
  "11545376":[["2026-10-22 15:44","Stacy Y. Lost: maybe lev has it?"]],
  "99183002":[["2026-10-22 17:28","Lev K MISSING: I think we're using it for one of the checkout computers"]],
  "76485437":[["2026-10-23 13:20","Missing - Wrong XLR cables are in this bag. Ethan K"]],
  "23024307":[["2026-10-23 13:21","MISC - little screw in baseplate that makes it so you can't put camera on it Ethan K"]],
  "92152007":[["2026-10-23 13:23","BROKEN - headphone plug for the headphones does not tighten well Ethan K"]],
  "23024371":[["2026-10-23 13:27","BROKEN - base plate screw popped out Ethan K"]],
  "16275406":[["2026-10-23 14:03","BROKEN - The lock is separating from the base. Ethan K"]],
  "87172497":[["2026-10-26 10:47","Jalal J MISC - Switch case upon return"]],
  "60933127":[["2026-10-27 15:29","Jalal J/Rick N/Robin M - DIRTY: Confirmed specks on the sensor that need cleaning"]],
  "23164663":[["2026-10-28 11:08","Dirty: Sensor needs cleaning -RM"]],
  "60048":[["2026-10-28 13:21","Jalal J BROKEN: Top Handle needs repair 05/07/26"]],
  "93472":[["2026-10-28 13:25","Jalal J - BROKEN - sent for repair"]],
  "79739294":[["2026-10-28 13:29","Broken - needs to be checked -RM"]],
  "22897404":[["2026-10-28 13:30","Broken - decide on replacement or not - RM"]],
  "2484616":[["2026-10-28 13:31","Broken - repair zipper or convert to tripod without bag -RM"]],
  "56950526":[["2026-10-28 13:31","Broken - repair or replace -RM"]],
  "79743276":[["2026-10-28 13:34","Broken: sent for repair -RM"]],
  "79743283":[["2026-10-28 13:34","Broken: sent for repair -RM"]],
  "76206228":[["2026-10-28 13:35","Broken: sent for repair -RM"]],
  "106196517":[["2026-10-28 13:35","Broken: repair or replace -RM"]],
  "32328250":[["2026-10-28 13:36","Jalal J - BROKEN - At Kurtz for repair"]],
  "119777532":[["2026-10-28 13:36","Broken: replace light stand -RM"]],
  "88334905":[["2026-10-28 13:38","Broken: Follow up with student for repair quote -RM"]],
  "88461378":[["2026-10-28 13:38","Rick N - BROKEN: Battery Compartment a little stuck and doesnt close easily. - AV RN july 26"],["2026-10-29 13:22","Rick N - BROKEN: At Kurtz - Battery Compartment a little stuck and doesnt close easily. - AV RN july 26"]],
  "1905370":[["2026-10-28 13:40","Jalal J - BROKEN: Headphone out not working LK 03/07/25 (Likely needs to be replaced)"],["2026-11-20 14:43","Jalal J - BROKEN: Headphone out not working LK 03/07/25 (Likely needs to be replaced)"]],
  "61282":[["2026-10-28 13:40","Tomris K - BROKEN: needs to be replaced"]],
  "68372":[["2026-10-28 13:45","Jalal J - BROKEN: Needs to be replaced"]],
  "113645348":[["2026-10-28 13:47","Jalal J - ERROR: -err 20, doesnt allow them to film/shoot, tb 06/04/2026"]],
  "138436849":[["2026-10-28 16:48","Missing :( - Nadia R"]],
  "113768321":[["2026-10-28 17:09","Jalal J - MISSING - whole kit is gone"]],
  "2771049":[["2026-10-29 10:34","Jalal J - MISC - This one is a much smaller model than the rest of them. It's a lot more flimsy"]],
  "88461781":[["2026-10-29 13:59","Padma. Lost - Hotshoe protector Rain Cover"]],
  "4248027":[["2026-10-29 16:30","Jalal J - MISC: Move to 77mm UV filter group upon return"]],
  "138436857":[["2026-10-30 13:43","MISSING - no content card Ethan K"],["2026-11-05 16:54","Padma. Lost - Recorder Cold Shoe"],["2026-11-23 15:38","Stacy Y. - LOST: came back with no cold shoe mount"]],
  "52123007":[["2026-10-30 14:18","vanessa r. - missing: missing one gobo thingy"]],
  "50102965":[["2026-10-30 14:19","vanessa r. borken: the tube needs to be fixed, it crack"]],
  "62153":[["2026-10-30 15:47","Angela T. - Lav mic clip broken"]],
  "32265952":[["2026-10-30 16:02","MISSING - JJ T."]],
  "138441317":[["2026-11-03 11:47","Sahana - Lost: student said they left editing room for 20 minutes and came back and SD card was gone"]],
  "50008024":[["2026-11-05 11:40","MIRANDA L. Lost - It's missing the USB-A to USB-C cable. (11/05/26)"]],
  "61359217":[["2026-11-06 14:39","BROKEN - sd card not working in camera (might be corrupted) - Ethan K"]],
  "119779235":[["2026-11-09 11:37","Jacob R. Lost: Egg crate and diffusion modifiers"],["2026-11-20 11:14","Missing screw on barn door - Isabelle L"]],
  "119779432":[["2026-11-09 14:11","BROKEN - One of the tripod extensions to grow taller won't tighten, keeps sliding. Ethan K"]],
  "32328462":[["2026-11-12 14:19","Padma. Broken - Student broke the lens hood (the student); Lev replaced it with a new one."]],
  "119779408":[["2026-11-13 15:32","Alize M. Misc issue: screws on the light flaps for both lights are missing (2 for one light and one for the other light!) -11/13/26"]],
  "119779412":[["2026-11-13 16:09","Padma. Misc issue- a small screw for the light plate is missing."],["2026-11-30 16:38","Jalal J - BROKE: Are we happy with the temp fix to get this back online?"]],
  "3803533":[["2026-11-13 17:06","Lev DIRTY: Sandy Was left on back counter, Rick knows more"]],
  "76485469":[["2026-11-15 14:23","Jalal J - MISSING - From condition note: \"11/6/26 - Missing 3.5mm to 3.5mm cable - JJ\""]],
  "17685007":[["2026-11-15 17:09","Jalal J - ERROR: From condition note: \"Student reported buzzing, needs testing - Alex 4/14/23\""]],
  "50216908":[["2026-11-16 14:14","Jacob R. Misc: Mic is making static noise"]],
  "32328465":[["2026-11-20 11:06","Jalal J - ERROR: Doesn't read SD Card. I think one of the pins in the reader on the camera might be bent? Rick, please take a look"]],
  "113645334":[["2026-11-24 16:55","Stacy Y. Lost: missing spare SD card. SD card container there but not SD card itself"]],
  "136327224":[["2026-11-30 11:16","Miranda L. Misc issue: battery expanded and can't be removed normally."]],
  "138441323":[["2026-11-30 11:29","Jalal J - BROKEN: seems like faulty design, but the lens mount on the lens itself is popping off, which creates errors on the camera for filming"]],
  "113401916":[["2026-11-30 15:24","Alize- Lost: 3.5 to 3.5mm cord"]],
  "46685":[["2026-12-01 15:28","Padma. Lost - The key card is missing"]],
  "3009757":[["2026-12-01 16:20","Jalal J - MISC: I found it without a case, but somebody tagged it irl and not in the system, so I don't know the story here"]],
  "24168500":[["2026-12-03 11:49","Error: When plugging in this hard drive to the computer, it says \"This disk was not readable\" - Aron"]],
  "79740180":[["2026-12-03 14:01","Miranda L. Lost: Battery charger is missing. Student will buy and send replacement or the original piece. Get in contact with them to share them the details for that."]],
  "78348372":[["2026-12-03 16:02","Miranda L. Lost: Strap missing but the student didn't even used the equipment."]]
};

function parseDate(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function resourceNumber(name) {
  const match = String(name || "").match(/(\d+)\s*$/);
  return match ? Number(match[1]) : 999999;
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

function displayWhen(value) {
  const text = String(value || "");
  return text.includes("T") ? text.slice(0, 16).replace("T", " ") : text;
}

const STAFF_FIRST_NAMES = new Set([
  "Alize", "Angela", "Aron", "Ethan", "Isabelle", "JacobRyan", "Jalal", "Lev",
  "Miranda", "Nadia", "Nawab", "Nicolette", "Padma", "Richard", "Robin",
  "Sahana", "Stacy", "Tomris", "Vanessa", "Varintorn"
]);

const STAFF_INITIALS = {
  "JJ": "Jalal",
  "RM": "Robin",
  "RN": "Richard"
};

function inferStaffFromNote(note) {
  const text = String(note || "").replace(/\s+/g, " ").trim();
  const name = /[A-Z][a-z]+/;
  const start = text.match(new RegExp(`^(${name.source})(?:\\s+[A-Z]\\.?|\\s+${name.source})?`));
  const separated = text.match(new RegExp(`(?:^|[-,]|\\s[-]\\s)\\s*(${name.source})(?:\\s+[A-Z]\\.?|\\s+${name.source})?`));
  for (const match of [start, separated]) {
    if (match && STAFF_FIRST_NAMES.has(match[1])) return match[1];
  }
  const initials = text.match(/-\s*([A-Z]{2})(?=\b|\s|\/|\d|$)/) ||
    text.match(/(?:^|\s)([A-Z]{2})(?=\b|\s|\/|\d|$)/);
  if (initials && STAFF_INITIALS[initials[1]]) return STAFF_INITIALS[initials[1]];
  const known = [...text.matchAll(new RegExp(`\\b(${name.source})\\b`, "g"))]
    .map(match => match[1])
    .find(word => STAFF_FIRST_NAMES.has(word));
  return known || "";
}

function redactNote(note) {
  return String(note || "").replace(/\s+/g, " ").trim();
}

function staffFor(item, event) {
  const staff = event?.staff || item?.staff ||
    itemsByOid[String(item?.oid || "")]?.staff;
  if (staff) return staff;
  const type = event?.type || (item.flagged ? "flag-set" : "flag-clear");
  const when = event?.t || item.last_set || "";
  const match = (STAFF_SEED[String(item.oid || "")] || [])
    .find(([t, kind]) => t === when && kind === type);
  if (match) return match[2];
  return inferStaffFromNote(event?.note || item?.note ||
    itemsByOid[String(item?.oid || "")]?.note);
}

function noteFor(item, event) {
  const note = event?.note || item?.note ||
    itemsByOid[String(item?.oid || "")]?.note;
  if (note) return redactNote(note, staffFor(item, event));
  const oid = String(item.oid || "");
  const match = (NOTE_SEED[oid] || []).find(([t, text]) => t === event?.t && text);
  return match ? redactNote(match[1]) : "";
}

function firstName(name) {
  return String(name || "").trim().split(/\s+/)[0] || "";
}

function offlineFor(item) {
  return Boolean(item.offline || itemsByOid[String(item.oid)]?.offline);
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
    group.items.sort((a, b) => resourceNumber(a.name) - resourceNumber(b.name) ||
      String(a.name || "").localeCompare(String(b.name || "")));
    const flagged = group.items.filter(item => item.flagged).length;
    const events = group.items.reduce((sum, item) => sum + ((item.sets || 0) + (item.clears || 0)), 0);
    return { ...group, flagged, events };
  }).sort((a, b) =>
    b.flagged - a.flagged ||
    b.events - a.events ||
    a.type.localeCompare(b.type));
}

function matchesType(group) {
  if (!group.items.length) return false;
  if (!query) return true;
  if (group.type.toLowerCase().includes(query)) return true;
  return group.items.some(item => String(item.name || "").toLowerCase().includes(query));
}

function displayGroup(group) {
  const items = includeOffline
    ? group.items
    : group.items.filter(item => !offlineFor(item));
  return {
    ...group,
    items,
    flagged: items.filter(item => item.flagged).length,
    events: items.reduce((sum, item) => sum + ((item.sets || 0) + (item.clears || 0)), 0)
  };
}

function renderTypeList() {
  const host = document.getElementById("type-list");
  const clear = document.getElementById("type-clear");
  clear.style.display = query ? "flex" : "none";
  const matches = groups.map(displayGroup).filter(matchesType);
  host.innerHTML = matches.map(group =>
    `<div class="type-row${group.type === selectedType ? " sel" : ""}"
          data-type="${esc(group.type)}">
      <span>${esc(group.type)}</span>
      <span class="type-meta">${group.items.length} units, ${group.flagged} flagged</span>
    </div>`).join("") ||
    `<div class="note">No matching resource types.</div>`;
}

function eventRow(item, event) {
  return `<li>
    <span class="ev-t">${esc(displayWhen(event.t))}</span>
    <span class='badge ${event.type === "flag-set" ? "open" : "clear"}'>${event.type === "flag-set" ? "flag set" : "cleared"}</span>
    ${staffFor(item, event) ? `<span class="ev-a">${esc(staffFor(item, event))}</span>` : ""}
    ${noteFor(item, event) ? `<div class="ev-n">${esc(noteFor(item, event))}</div>` : ""}
  </li>`;
}

function renderTypeDetail(data) {
  const host = document.getElementById("type-detail");
  const group = groups.map(displayGroup).find(g => g.type === selectedType);
  if (!group) {
    host.innerHTML = "";
    return;
  }
  const openItems = group.items.filter(item => item.flagged);
  let html = "<h3>Currently flagged</h3>";
  html += openItems.length
    ? `<table>
        <thead><tr><th>Resource</th><th>Flagged</th><th>By</th><th>Note</th></tr></thead>
        <tbody>${openItems.map(item => {
          const events = Array.isArray(item.events) && item.events.length ? item.events : [];
          const event = events.find(ev => ev.type === "flag-set") ||
            { t: item.last_set || item.flagged_at || "", type: "flag-set" };
          const flaggedLabel = displayWhen(event.t) || "&mdash;";
          const checkedOut = itemsByOid[String(item.oid)]?.checked_out
            ? `<span class="out">Checked out</span>` : "";
          const staff = firstName(staffFor(item, event));
          const note = noteFor(item, event);
          return `<tr><td>${esc(item.name)}
            ${offlineFor(item) ? `<span class="badge offline">offline</span>` : ""}${checkedOut}</td>
            <td>${esc(flaggedLabel)}</td>
            <td>${staff ? esc(staff) : "&mdash;"}</td>
            <td>${note ? esc(note) : "&mdash;"}</td></tr>`;
        }).join("")}</tbody></table>`
    : `<div class="note">No items currently flagged.</div>`;
  html += "<h3>Flag history</h3>";
  html += group.items.map(item => {
    const open = Boolean(item.flagged);
    const events = Array.isArray(item.events) && item.events.length
      ? item.events
      : null;
    const setLines = [];
    if (events) {
      const chronological = [...events].sort((a, b) =>
        (parseDate(a.t)?.getTime() || 0) - (parseDate(b.t)?.getTime() || 0));
      const latestSet = [...chronological].reverse()
        .find(ev => ev.type === "flag-set");
      for (let i = 0; i < chronological.length; i++) {
        const event = chronological[i];
        if (event.type !== "flag-set") continue;
        const active = open && event === latestSet;
        let clearEvent = null;
        if (!active) {
          for (let j = i + 1; j < chronological.length; j++) {
            if (chronological[j].type === "flag-set") break;
            if (chronological[j].type === "flag-clear") {
              clearEvent = chronological[j];
              break;
            }
          }
        }
        setLines.push({
          event,
          cleared: Boolean(clearEvent),
          clearEvent,
          active
        });
      }
    } else {
      const event = { t: item.last_set || "", type: open ? "flag-set" : "flag-clear" };
      setLines.push({ event, cleared: false, clearEvent: null, active: open });
    }
    const setLine = line => {
      const staff = firstName(staffFor(item, line.event));
      const note = noteFor(item, line.event);
      const cleared = line.cleared
        ? ` <span class="ev-clear">(Cleared on ${esc(displayWhen(line.clearEvent.t))} by ${esc(firstName(staffFor(item, line.clearEvent)))})</span>`
        : "";
      return `<li>${esc(displayWhen(line.event.t))}${staff ? ` - ${esc(staff)}` : ""}${note ? `: ${esc(note)}` : ""}${cleared}</li>`;
    };
    const active = setLines.filter(line => line.active);
    const inactive = setLines.filter(line => !line.active);
    let body = `<ul class="ev-list">${active.map(setLine).join("")}</ul>`;
    if (inactive.length) {
      body += `<div class="ev-inactive"><ul class="ev-list">${inactive.map(setLine).join("")}</ul></div>`;
    }
    return `<div class="res-block${open ? "" : " inactive"}">
      <div class="res-head">${esc(item.name)}
        <span class='badge ${open ? "open" : "clear"}'>${open ? "flagged" : "clear"}</span>
        ${offlineFor(item) ? `<span class="badge offline">offline</span>` : ""}
      </div>
      ${body}
    </div>`;
  }).join("");
  host.innerHTML = html;
}

function render(data) {
  buildGroups(data);
  const selected = groups.find(group => group.type === selectedType);
  if (!selected || !matchesType(displayGroup(selected))) {
    selectedType = groups.map(displayGroup).filter(matchesType)[0]?.type || null;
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

document.getElementById("include-offline").addEventListener("change", event => {
  includeOffline = event.target.checked;
  const selected = groups.find(group => group.type === selectedType);
  if (!selected || !matchesType(displayGroup(selected))) {
    selectedType = groups.map(displayGroup).filter(matchesType)[0]?.type || null;
  }
  renderTypeList();
  renderTypeDetail();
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
