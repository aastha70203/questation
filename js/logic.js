/* Pure rules: no page, no storage. Covered by tests/logic.test.js. */

export const BASE_HOBBIES = ['drawing', 'painting', 'reading', 'running', 'food exploration', 'videography'];

const GUESS = [
  [/\b(draw|drawing|sketch(ing)?)\b/i, 'drawing'],
  [/\bpaint(ing)?\b/i, 'painting'],
  [/\b(read|reading|book)\b/i, 'reading'],
  [/\b(run|running|jog|jogging)\b|\b\d+\s?km\b/i, 'running'],
  [/\b(food|eat|restaurant|cafe|cuisine|dish)\b|café/i, 'food exploration'],
  [/\b(video|videography|film|reel)\b/i, 'videography'],
];
export const guessHobby = (text) => (GUESS.find(([re]) => re.test(text)) || [])[1] || '';

/* "i wanna go for a 5 km run" -> "5 km run" */
export function titleFrom(text) {
  const clean = text.trim().replace(/^i\s*(wanna|want to|would like to)\s+/i, '').replace(/^go for\s+(a\s+|an\s+)?/i, '');
  return clean || text.trim();
}

const IDEAS = {
  drawing: ['walk to a random area and draw a tree', 'draw a pretty reference'],
  painting: ['paint something you saw today', 'take your paints somewhere new'],
  reading: ['read a book in a park'],
  running: ['go for a 5 km run'],
  'food exploration': ['try an Afghani food place', 'try a food place you have never been to'],
  videography: ['do a crazy videography task'],
};
export function ideasFor(hobbies) {
  const list = hobbies.length ? hobbies : BASE_HOBBIES;
  return list.flatMap((h) => (IDEAS[h] || [`spend an hour on ${h}, somewhere new`]).map((title) => ({ title, hobby: h })));
}
/* random pick that avoids repeating the previous one */
export function pick(list, previous, random = Math.random) {
  const repeat = (x) => x === previous || (previous?.title !== undefined && x.title === previous.title);
  const pool = list.length > 1 ? list.filter((x) => !repeat(x)) : list;
  return pool[Math.floor(random() * pool.length)];
}

export const KIND_MESSAGES = [
  ['hey you,', 'no rush at all.'],
  ['still yours,', 'whenever you are.'],
  ['soft day?', 'that is okay.'],
  ['no pressure,', 'it can wait.'],
];

export function isMissed(q, now = Date.now()) {
  return q.status === 'upcoming' && q.at > 0 && q.at < now;
}
export const sameDay = (a, b) => Boolean(a) && new Date(a).toDateString() === new Date(b).toDateString();
export const hobbyHistory = (quests, hobby) => quests.filter((q) => q.hobby === hobby && q.status === 'done').sort((a, b) => b.doneAt - a.doneAt);

/* ---------- calendar file (.ics) ---------- */
const DAY = 86400000;
const WEEKDAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

/* Times with a Z are UTC; all others are read as this computer's local time. All-day dates return 0. */
function icsTime(value) {
  const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z?)$/.exec(value || '');
  if (!m) return 0;
  const [, y, mo, d, h, mi, s, z] = m;
  const parts = [+y, +mo - 1, +d, +h, +mi, +s];
  return z ? Date.UTC(...parts) : new Date(...parts).getTime();
}
function icsDuration(value) {
  const m = /^P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(value || '');
  if (!m) return 0;
  const [, w = 0, d = 0, h = 0, mi = 0, s = 0] = m;
  return (w * 7 * 86400 + d * 86400 + h * 3600 + mi * 60 + +s) * 1000;
}

/* Start times of one event inside [from, to]. Handles daily and weekly repeats. */
function occurrences(start, rule, skip, from, to) {
  if (!rule) return [start];
  const r = Object.fromEntries(rule.split(';').map((p) => p.split('=')));
  if (r.FREQ !== 'DAILY' && r.FREQ !== 'WEEKLY') return [start];
  const interval = Number(r.INTERVAL) || 1;
  const count = Number(r.COUNT) || Infinity;
  const until = r.UNTIL ? (icsTime(r.UNTIL) || icsTime(`${r.UNTIL}T235959`)) : Infinity;
  const first = new Date(start);
  const days = r.BYDAY ? r.BYDAY.split(',') : [WEEKDAYS[first.getDay()]];
  const out = [];
  let made = 0;
  const weekStart = new Date(first);
  weekStart.setDate(first.getDate() - ((first.getDay() + 6) % 7)); // Monday
  for (let i = 0; i < 4000 && made < count; i += 1) {
    const day = new Date(first);
    day.setDate(first.getDate() + i);
    const t = day.getTime();
    if (t > until || t > to) break;
    if (r.FREQ === 'DAILY') {
      if (i % interval) continue;
      if (r.BYDAY && !days.includes(WEEKDAYS[day.getDay()])) continue;
    } else {
      const week = Math.floor(Math.round((t - weekStart.getTime()) / DAY) / 7);
      if (week % interval || !days.includes(WEEKDAYS[day.getDay()])) continue;
    }
    made += 1;
    if (t >= from - DAY && !skip.has(t)) out.push(t);
  }
  return out;
}

/* Returns only busy time ranges; event names are never kept. */
export function parseICS(text, now = Date.now(), horizon = 30 * DAY) {
  const lines = text.replace(/\r?\n[ \t]/g, '').split(/\r?\n/);
  const busy = [];
  let event = null;
  let nested = 0;
  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') { event = { skip: new Set() }; continue; }
    if (!event) continue;
    if (line.startsWith('BEGIN:')) { nested += 1; continue; }
    if (nested) { if (line.startsWith('END:')) nested -= 1; continue; }
    if (line === 'END:VEVENT') {
      const { start, end, duration, rule, skip, free } = event;
      const length = end ? end - start : duration;
      if (start && length > 0 && !free) {
        for (const t of occurrences(start, rule, skip, now, now + horizon)) {
          if (t + length > now && t < now + horizon) busy.push([t, t + length]);
        }
      }
      event = null;
      continue;
    }
    const colon = line.indexOf(':');
    if (colon < 0) continue;
    const key = line.slice(0, colon).split(';')[0];
    const value = line.slice(colon + 1);
    if (key === 'DTSTART') event.start = icsTime(value);
    else if (key === 'DTEND') event.end = icsTime(value);
    else if (key === 'DURATION') event.duration = icsDuration(value);
    else if (key === 'RRULE') event.rule = value;
    else if (key === 'EXDATE') value.split(',').forEach((v) => event.skip.add(icsTime(v)));
    else if (key === 'TRANSP' && value === 'TRANSPARENT') event.free = true;
    else if (key === 'STATUS' && value === 'CANCELLED') event.free = true;
  }
  return busy.sort((a, b) => a[0] - b[0]);
}

/* One-hour openings between 8am and 8pm over the next week. */
export function freeSlots(busy, now = Date.now(), length = 3600000) {
  const slots = [];
  for (let d = 0; d < 7; d += 1) {
    let inDay = 0;
    const base = new Date(now);
    base.setDate(base.getDate() + d);
    for (let minutes = 8 * 60; minutes <= 20 * 60 - length / 60000 && inDay < 3; minutes += 30) {
      const t = new Date(base);
      t.setHours(0, minutes, 0, 0);
      const s = t.getTime();
      if (s < now + 3600000) continue;
      if (busy.some(([a, b]) => s < b && s + length > a)) continue;
      slots.push(s);
      inDay += 1;
      minutes += 180; // spread suggestions through the day
    }
  }
  return slots;
}

/* Opens Google Calendar with the quest filled in; the person presses save there. */
export function calendarLink(q) {
  const stamp = (t) => new Date(t).toISOString().replace(/[-:]|\.\d{3}/g, '');
  const params = new URLSearchParams({ action: 'TEMPLATE', text: q.title, dates: `${stamp(q.at)}/${stamp(q.at + 3600000)}` });
  if (q.where) params.set('location', q.where);
  return `https://calendar.google.com/calendar/render?${params}`;
}

/* ---------- location ---------- */
export function distanceKm(a, b) {
  const rad = (d) => (d * Math.PI) / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

/* Closest match for a place. "Near" means inside its outline, give or take 300 m and the device's own error. */
export function nearSpot(here, spots) {
  const slack = 0.3 + Math.min((here.accuracy || 0) / 1000, 1);
  const clamp = (v, low, high) => Math.min(Math.max(v, low), high);
  const ranked = spots.map((spot) => {
    const [south, north, west, east] = spot.box;
    return { spot, km: distanceKm(here, { lat: clamp(here.lat, south, north), lon: clamp(here.lon, west, east) }) };
  }).sort((a, b) => a.km - b.km);
  return { ...ranked[0], near: ranked[0].km <= slack };
}

/* ---------- sync ---------- */
export const photoIds = (d) => [...new Set([d.avatar, ...d.quests.flatMap((q) => q.photos)].filter((id) => id && !id.startsWith('data:')))];

/* Quest by quest, the latest edit wins. "first" is a browser meeting this account: keep hobbies from both. */
export function merge(local, remote, first = false) {
  if (!remote) return local;
  const quests = new Map(remote.quests.map((q) => [q.id, q]));
  for (const q of local.quests) {
    const other = quests.get(q.id);
    if (!other || (q.changed || 0) >= (other.changed || 0)) quests.set(q.id, q);
  }
  const localNewer = (local.profileAt || 0) > (remote.profileAt || 0);
  const [win, lose] = localNewer ? [local, remote] : [remote, local];
  const both = (key) => (first ? [...new Set([...(win[key] || []), ...(lose[key] || [])])] : win[key] || []);
  return {
    ...local,
    ready: Boolean(local.ready || remote.ready),
    name: win.name || (first ? lose.name : ''),
    about: win.about || (first ? lose.about : ''),
    avatar: win.avatar || (first ? lose.avatar : ''),
    displayName: win.displayName || (first ? lose.displayName || '' : ''),
    followMode: win.followMode || lose.followMode || 'approve',
    hobbies: both('hobbies'),
    past: both('past'),
    profileAt: win.profileAt || 0,
    quests: [...quests.values()].sort((a, b) => a.made - b.made),
  };
}

/* ---------- sharing ---------- */
/* what friends get: finished quests only, no place, plan or notes */
export const sharedRows = (d, user) => d.quests.filter((q) => q.status === 'done').map((q) => ({
  user_id: user,
  id: q.id,
  title: String(q.title).slice(0, 200),
  hobby: String(q.hobby || '').slice(0, 40),
  done_at: new Date(q.doneAt || q.made).toISOString(),
  photos: q.photos.filter((p) => !p.startsWith('data:')).slice(0, 30),
  explore: Boolean(q.explore),
  author_name: String(d.displayName || '').slice(0, 40),
}));

/* ---------- reading one sentence ---------- */
/* "try afghani food at Kabul Darbar tomorrow 7pm then a walk" ->
   { title, where, around, at } ; at is null when no time was mentioned */
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const PARTS = { morning: 9, afternoon: 15, evening: 18, night: 20 };

export function readPlan(text, now = Date.now()) {
  let rest = ` ${String(text).replace(/\s+/g, ' ').trim()} `;
  const take = (re) => {
    const m = rest.match(re);
    if (m) rest = rest.replace(m[0], ' ');
    return m;
  };
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  let day = null;
  let hour = null;
  let minute = 0;
  let at = null;
  let rolls = false; // a bare time that has passed moves to tomorrow

  const rel = take(/\bin\s+(\d+|an?|half an?)\s*(hours?|hrs?|minutes?|mins?)\b/i);
  if (rel) {
    const n = /^half/i.test(rel[1]) ? 0.5 : /^an?$/i.test(rel[1]) ? 1 : Number(rel[1]);
    at = now + n * (/^h/i.test(rel[2]) ? 3600000 : 60000);
  }

  const dayWord = take(/\b(?:on\s+|this\s+|next\s+)?(day after tomorrow|tomorrow|today|tonight|weekend|sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/i);
  if (dayWord) {
    const w = dayWord[1].toLowerCase();
    day = new Date(today);
    if (w === 'tomorrow') day.setDate(day.getDate() + 1);
    else if (w === 'day after tomorrow') day.setDate(day.getDate() + 2);
    else if (w === 'tonight') hour = 20;
    else if (w === 'weekend') { if (day.getDay() !== 6 && day.getDay() !== 0) day.setDate(day.getDate() + 6 - day.getDay()); }
    else if (w !== 'today') {
      let ahead = (DAYS.indexOf(w) - day.getDay() + 7) % 7;
      if (ahead === 0 && /^next/i.test(dayWord[0])) ahead = 7;
      day.setDate(day.getDate() + ahead);
    }
  }

  const date = take(new RegExp(`\\b(?:on\\s+)?(?:(\\d{1,2})(?:st|nd|rd|th)?\\s+(${MONTHS.join('|')})[a-z]*|(${MONTHS.join('|')})[a-z]*\\s+(\\d{1,2})(?:st|nd|rd|th)?)\\b`, 'i'));
  if (date) {
    const d = Number(date[1] || date[4]);
    const mo = MONTHS.indexOf((date[2] || date[3]).toLowerCase().slice(0, 3));
    day = new Date(today.getFullYear(), mo, d);
    if (day < today) day.setFullYear(day.getFullYear() + 1);
  }

  const clock = take(/\b(?:at\s+|by\s+)?(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)\b/i) || take(/\b(?:at\s+|by\s+)?([01]?\d|2[0-3]):([0-5]\d)\b/);
  if (clock) {
    hour = Number(clock[1]) % (clock[3] ? 12 : 24) + (clock[3]?.toLowerCase() === 'pm' ? 12 : 0);
    minute = Number(clock[2] || 0);
    rolls = !day;
  } else {
    const noon = take(/\b(?:at\s+)?(noon|midday|midnight)\b/i);
    if (noon) { hour = /midnight/i.test(noon[1]) ? 0 : 12; rolls = !day; }
    const part = !noon && take(/\b(?:in\s+the\s+|this\s+|at\s+)?(morning|afternoon|evening|night)\b/i);
    if (part) { hour = PARTS[part[1].toLowerCase()]; rolls = !day; }
  }

  if (at === null && (day || hour !== null)) {
    const d = new Date(day || today);
    d.setHours(hour ?? 10, minute, 0, 0);
    if (d.getTime() <= now && rolls) d.setDate(d.getDate() + 1);
    at = d.getTime();
  }

  const then = take(/(?:,\s*|\s)(?:and\s+then|then|after that|afterwards|followed by)\s+(.+?)\s*$/i);
  const around = then ? `${then[1].replace(/[.,!]+$/, '').trim()} after` : '';

  const place = take(/\s(?:at|near|around)\s+(.+?)(?=\s+and\s|\s+to\s|\s+for\s|,|\s*$)/i)
    || take(/\sin\s+([A-Z][\w'’&-]*(?:\s+(?:[A-Z][\w'’&-]*|of|the|de))*)/)
    || rest.match(/\sto\s+([A-Z][\w'’&-]*(?:\s+(?:[A-Z][\w'’&-]*|of|the|de))*)/); // "go to X" stays in the title
  const where = place ? place[1].replace(/[.,!]+$/, '').trim() : '';

  const left = rest.replace(/\s*,\s*/g, ' ').replace(/\s+/g, ' ').trim()
    .replace(/(?:\s+(?:and|then|on|at|by|this|next))+$/i, '').replace(/[.,!]+$/, '').trim();
  return { title: titleFrom(left || String(text)), where, around, at };
}

/* the "secret address in iCal format" from a Google Calendar's settings */
export const isCalendarLink = (url) => /^https:\/\/calendar\.google\.com\/calendar\/ical\/[^/?#\s]+\/(private-[0-9a-f]+|public)\/basic\.ics$/.test(String(url).trim());
