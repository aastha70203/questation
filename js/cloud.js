/* Sign-in by email link, and sync. Plain web requests, no outside code. */
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';
import { data, replaceData, photo, putPhoto, trash, emptyTrash, blank } from './store.js';
import { merge, photoIds } from './logic.js';
import { ensureProfile, publish, forget } from './social.js';
import { forgetLink } from './calendarlink.js';

const SESSION = 'questation-session';
const PENDING = 'questation-signing-in';
const UPLOADED = 'questation-uploaded';
const read = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
const write = (key, value) => localStorage.setItem(key, JSON.stringify(value));

export const session = () => read(SESSION, null);
export let status = '';
const listeners = new Set();
export const onStatus = (fn) => { listeners.clear(); listeners.add(fn); };
const report = (text) => { status = text; listeners.forEach((fn) => fn(text)); };

export async function request(path, { token, headers = {}, wait = 30000, ...options } = {}) {
  const response = await fetch(SUPABASE_URL + path, {
    ...options,
    headers: { apikey: SUPABASE_KEY, ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
    signal: AbortSignal.timeout(wait),
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    const error = new Error(body.msg || body.message || body.error_description || `request failed (${response.status})`);
    error.status = response.status;
    throw error;
  }
  return response;
}
export const jsonBody = (body, headers = {}) => ({ method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });

export async function sendLink(email) {
  const back = location.origin + location.pathname;
  await request(`/auth/v1/otp?redirect_to=${encodeURIComponent(back)}`, jsonBody({ email, create_user: true }));
  write(PENDING, email.toLowerCase());
}

/* The email link comes back with tokens after the #. Only accept them if this browser asked for them. */
export async function takeRedirect() {
  const params = new URLSearchParams(location.hash.slice(1));
  if (!params.has('access_token') && !params.has('error')) return '';
  history.replaceState(null, '', `${location.pathname}#signin`);
  if (params.has('error')) return params.get('error_description') || 'that link did not work. ask for a new one.';
  try {
    const access = params.get('access_token');
    const user = await (await request('/auth/v1/user', { token: access })).json();
    if (user.email?.toLowerCase() !== read(PENDING, '')) return 'open the link in the same browser where you asked for it.';
    write(SESSION, { access, refresh: params.get('refresh_token'), expires: Date.now() + Number(params.get('expires_in')) * 1000, id: user.id, email: user.email });
    localStorage.removeItem(PENDING);
    return '';
  } catch (error) { return `could not sign in: ${error.message}`; }
}

export async function token() {
  const s = session();
  if (!s) throw new Error('not signed in');
  if (s.expires > Date.now() + 60000) return s.access;
  try {
    const next = await (await request('/auth/v1/token?grant_type=refresh_token', jsonBody({ refresh_token: s.refresh }))).json();
    write(SESSION, { ...s, access: next.access_token, refresh: next.refresh_token, expires: Date.now() + next.expires_in * 1000 });
    return next.access_token;
  } catch (error) {
    if (error.status === 400 || error.status === 401) localStorage.removeItem(SESSION);
    throw error;
  }
}

const toDataUrl = (blob) => new Promise((resolve) => { const r = new FileReader(); r.onload = () => resolve(r.result); r.readAsDataURL(blob); });

async function syncPhotos(access, user, ids) {
  const uploaded = new Set(read(UPLOADED, []));
  let failed = 0;
  for (const id of ids) {
    try {
      const local = await photo(id);
      if (!local) {
        const response = await request(`/storage/v1/object/authenticated/photos/${user}/${id}`, { token: access });
        await putPhoto(id, await toDataUrl(await response.blob()));
      } else if (!uploaded.has(`${user}/${id}`)) {
        const blob = await (await fetch(local)).blob();
        await request(`/storage/v1/object/photos/${user}/${id}`, { token: access, method: 'POST', headers: { 'Content-Type': 'image/jpeg', 'x-upsert': 'true' }, body: blob });
      }
      uploaded.add(`${user}/${id}`);
    } catch { failed += 1; }
  }
  write(UPLOADED, [...uploaded]);
  for (const id of trash()) {
    try { await request(`/storage/v1/object/photos/${user}/${id}`, { token: access, method: 'DELETE' }); emptyTrash(id); }
    catch (error) { if (error.status === 400 || error.status === 404) emptyTrash(id); }
  }
  return failed;
}

let running;
let again = false;
/* returns true if this browser's copy changed */
export function sync() {
  if (!session()) return Promise.resolve(false);
  if (running) { again = true; return running; }
  /* something may be edited while a sync is on its way: go round once more */
  running = (async () => {
    let changed = false;
    do { again = false; changed = (await doSync()) || changed; } while (again && session());
    return changed;
  })().finally(() => { running = undefined; });
  return running;
}
async function doSync() {
  report('syncing...');
  try {
    const access = await token();
    const user = session().id;
    const rows = await (await request(`/rest/v1/journals?select=data&user_id=eq.${user}`, { token: access })).json();
    const remote = rows[0]?.data;
    const before = JSON.stringify(data);
    /* this browser holds someone else's journal: never mix the two */
    const switched = data.owner && data.owner !== user;
    if (switched) forgetLink(); // the last person's calendar is theirs, not this person's
    const mine = switched ? blank() : data;
    const merged = merge(mine, remote, mine.owner !== user);
    merged.owner = user;
    replaceData(merged);
    const failed = await syncPhotos(access, user, photoIds(merged));
    const { calendar, ...shared } = data;
    await request('/rest/v1/journals', { token: access, ...jsonBody({ user_id: user, data: shared, updated_at: new Date().toISOString() }, { Prefer: 'resolution=merge-duplicates' }) });
    await ensureProfile();
    await publish();
    report(failed ? `synced, but ${failed} photo(s) could not be copied` : `synced ${new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`);
    return JSON.stringify(data) !== before;
  } catch (error) {
    report(`not synced: ${error.message}. your changes are safe in this browser.`);
    return false;
  }
}

export async function signOut() {
  await sync();
  try { await request('/auth/v1/logout?scope=local', { token: await token(), method: 'POST' }); } catch { /* offline: forget it here anyway */ }
  localStorage.removeItem(SESSION);
  forget();
  report('');
}
