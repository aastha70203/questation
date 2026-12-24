/* Friends and Explore. What is shared: title, hobby, date and photos of finished quests. Never place, plan or notes. */
import { request, token, jsonBody, session } from './cloud.js';
import { data } from './store.js';
import { sharedRows } from './logic.js';

const PROFILE = 'questation-profile';
const PUBLISHED = 'questation-published';
const read = (key) => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
const get = async (path) => (await request(path, { token: await token() })).json();
const rpc = async (name, args = {}) => {
  const response = await request(`/rest/v1/rpc/${name}`, { token: await token(), ...jsonBody(args) });
  const text = await response.text();
  return text ? JSON.parse(text) : null;
};

export const myProfile = () => { const p = read(PROFILE); return p?.user === session()?.id ? p : null; };

/* creates the profile on first use, and keeps name and follow setting in step */
export async function ensureProfile(force = false) {
  const user = session()?.id;
  const wanted = { name: data.displayName || '', mode: data.followMode || 'approve' };
  const have = myProfile();
  if (!force && have && have.name === wanted.name && have.mode === wanted.mode) return have;
  const [row] = await rpc('ensure_profile', { p_name: wanted.name, p_mode: wanted.mode });
  const profile = { user, code: row.code, name: row.display_name, mode: row.follow_mode };
  localStorage.setItem(PROFILE, JSON.stringify(profile));
  return profile;
}

/* every finished quest goes to friends; skipped when nothing changed */
export async function publish() {
  const user = session().id;
  const rows = sharedRows(data, user);
  const stamp = `${user}:${JSON.stringify(rows)}`;
  if (localStorage.getItem(PUBLISHED) === stamp) return;
  const access = await token();
  if (rows.length) {
    await request('/rest/v1/shared_quests?on_conflict=user_id,id', { token: access, ...jsonBody(rows, { Prefer: 'resolution=merge-duplicates' }) });
  }
  const live = await get(`/rest/v1/shared_quests?select=id&user_id=eq.${user}`);
  const gone = live.map((r) => r.id).filter((id) => !rows.some((r) => r.id === id));
  if (gone.length) {
    const list = gone.map((id) => `"${encodeURIComponent(id)}"`).join(',');
    await request(`/rest/v1/shared_quests?user_id=eq.${user}&id=in.(${list})`, { token: access, method: 'DELETE' });
  }
  localStorage.setItem(PUBLISHED, stamp);
}

export function forget() {
  localStorage.removeItem(PROFILE);
  localStorage.removeItem(PUBLISHED);
}

export const people = () => rpc('my_people');
export const followCode = (code) => rpc('follow_code', { p_code: code });
export const answer = (follower, accept) => rpc('answer_request', { p_follower: follower, p_accept: accept });
export async function unlink(follower, followee) {
  await request(`/rest/v1/follows?follower=eq.${follower}&followee=eq.${followee}`, { token: await token(), method: 'DELETE' });
}

export async function friendsFeed() {
  const ids = [...new Set((await people()).filter((p) => p.direction === 'following' && p.status === 'accepted').map((p) => p.user_id))];
  if (!ids.length) return [];
  return get(`/rest/v1/shared_quests?select=*&user_id=in.(${ids.join(',')})&order=done_at.desc&limit=30`);
}
export const exploreFeed = () => get('/rest/v1/shared_quests?select=*&explore=is.true&order=done_at.desc&limit=40');

const photos = new Map();
export function sharedPhoto(path) {
  if (!photos.has(path)) {
    photos.set(path, (async () => {
      const response = await request(`/storage/v1/object/authenticated/photos/${path}`, { token: await token() });
      return URL.createObjectURL(await response.blob());
    })().catch(() => { photos.delete(path); return ''; }));
  }
  return photos.get(path);
}
