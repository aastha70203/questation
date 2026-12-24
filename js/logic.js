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
