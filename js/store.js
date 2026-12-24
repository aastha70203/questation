/* Everything is saved in this browser: text in localStorage, photos in IndexedDB.
   To add accounts and sync, replace the functions in this file. */

const KEY = 'questation';
export const blank = () => ({ owner: '', profileAt: 0, displayName: '', followMode: 'approve', ready: false, name: '', about: '', avatar: '', hobbies: [], past: [], quests: [], calendar: null });

function load() {
  try { return { ...blank(), ...JSON.parse(localStorage.getItem(KEY) || '{}') }; }
  catch { return blank(); }
}
export let data = load();

/* remember what each part looked like, so an edit can be time-stamped for syncing */
const fingerprint = (q) => JSON.stringify({ ...q, changed: 0 });
const profileOf = (d) => JSON.stringify([d.name, d.about, d.avatar, d.hobbies, d.past, d.displayName, d.followMode]);
let seen;
let seenProfile;
function remember() {
  seen = new Map(data.quests.map((q) => [q.id, fingerprint(q)]));
  seenProfile = profileOf(data);
}
remember();
let afterSave = () => {};
export const onSave = (fn) => { afterSave = fn; };

/* take a merged copy from sync without re-stamping it */
export function replaceData(next) {
  data = next;
  remember();
  localStorage.setItem(KEY, JSON.stringify(data));
}

export function save() {
  for (const q of data.quests) if (seen.get(q.id) !== fingerprint(q)) q.changed = Date.now();
  if (seenProfile !== profileOf(data)) data.profileAt = Date.now();
  remember();
  try { localStorage.setItem(KEY, JSON.stringify(data)); afterSave(); return true; }
  catch { alert('This browser would not save that change. Its storage may be full or switched off.'); return false; }
}
/* another tab saved: take its copy so we do not overwrite it */
export function onOutsideChange(callback) {
  addEventListener('storage', (e) => { if (e.key === KEY || e.key === null) { data = load(); remember(); callback(); } });
}

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export const quest = (id) => data.quests.find((q) => q.id === id);

export function newQuest(fields) {
  const q = { id: uid(), made: Date.now(), title: '', where: '', around: '', at: 0, hobby: '', status: 'upcoming', doneAt: 0, photos: [], useLocation: false, checkedInAt: 0, ...fields };
  data.quests.push(q);
  save();
  return q;
}
export function addHobby(name) {
  const n = name.trim().toLowerCase();
  if (n && !data.hobbies.includes(n)) data.hobbies.push(n);
  return n;
}
export function markDone(q) { q.status = 'done'; q.doneAt = Date.now(); save(); }

/* ---------- photos ---------- */
let dbPromise;
function db() {
  dbPromise ||= new Promise((resolve, reject) => {
    const open = indexedDB.open(KEY, 1);
    open.onupgradeneeded = () => open.result.createObjectStore('photos');
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
  return dbPromise;
}
async function tx(mode, run) {
  const store = (await db()).transaction('photos', mode).objectStore('photos');
  return new Promise((resolve, reject) => {
    const request = run(store);
    request.transaction.oncomplete = () => resolve(request.result);
    request.transaction.onabort = () => reject(request.transaction.error);
  });
}

/* shrink first, so a phone photo does not take megabytes */
async function shrink(file) {
  const bitmap = await createImageBitmap(file);
  const k = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * k);
  canvas.height = Math.round(bitmap.height * k);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', 0.78);
}
export async function addPhoto(file) {
  const url = await shrink(file);
  const id = uid();
  await tx('readwrite', (s) => s.put(url, id));
  return id;
}
export const photo = (id) => tx('readonly', (s) => s.get(id)).catch(() => '');
export const putPhoto = (id, url) => tx('readwrite', (s) => s.put(url, id));
/* photos removed here still need removing from the account */
const TRASH = 'questation-trash';
export const trash = () => { try { return JSON.parse(localStorage.getItem(TRASH)) || []; } catch { return []; } };
export const emptyTrash = (id) => localStorage.setItem(TRASH, JSON.stringify(trash().filter((x) => x !== id)));
export function removePhoto(id) {
  localStorage.setItem(TRASH, JSON.stringify([...trash(), id]));
  return tx('readwrite', (s) => s.delete(id)).catch(() => {});
}

/* the first version kept pictures inside localStorage; move them across */
export async function migrate() {
  let changed = false;
  for (const q of data.quests) {
    for (let i = 0; i < q.photos.length; i += 1) {
      if (!q.photos[i].startsWith('data:')) continue;
      try {
        const id = uid();
        await tx('readwrite', (s) => s.put(q.photos[i], id));
        q.photos[i] = id;
        changed = true;
      } catch { /* leave it where it is; it still displays */ }
    }
  }
  if (changed) save();
}
