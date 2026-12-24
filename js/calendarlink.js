/* Live calendar from a Google Calendar secret address. The address stays in this browser;
   supabase/functions/busy fetches it and returns timing lines only, which become busy times here. */
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';
import { data, save } from './store.js';
import { parseICS, isCalendarLink } from './logic.js';

const KEY = 'questation-calendar-link';
const STALE = 6 * 3600000;

export const calendarLink = () => localStorage.getItem(KEY) || '';

export async function readLink(url = calendarLink()) {
  url = url.trim();
  if (!isCalendarLink(url)) throw new Error('that does not look like a google calendar secret address');
  const response = await fetch(`${SUPABASE_URL}/functions/v1/busy`, {
    method: 'POST',
    headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ url }),
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw new Error((await response.json().catch(() => ({}))).message || 'could not read your calendar');
  data.calendar = { importedAt: Date.now(), busy: parseICS(await response.text()), source: 'link' };
  localStorage.setItem(KEY, url);
  save();
  return data.calendar;
}

/* quietly refreshes when the busy times are a few hours old; true if something changed */
export async function refreshIfOld() {
  if (!calendarLink() || (data.calendar && Date.now() - data.calendar.importedAt < STALE)) return false;
  try { await readLink(); return true; } catch { return false; }
}

export function forgetLink() {
  localStorage.removeItem(KEY);
}
