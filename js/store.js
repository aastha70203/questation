/* Everything is saved in this browser: text in localStorage, photos in IndexedDB.
   To add accounts and sync, replace the functions in this file. */

const KEY = 'questation';
const blank = () => ({ ready: false, name: '', about: '', avatar: '', hobbies: [], past: [], quests: [], calendar: null });

function load() {
  try { return { ...blank(), ...JSON.parse(localStorage.getItem(KEY) || '{}') }; }
  catch { return blank(); }
}
export let data = load();

export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(data)); return true; }
  catch { alert('This browser would not save that change. Its storage may be full or switched off.'); return false; }
}
/* another tab saved: take its copy so we do not overwrite it */
export function onOutsideChange(callback) {
  addEventListener('storage', (e) => { if (e.key === KEY || e.key === null) { data = load(); callback(); } });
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
export const removePhoto = (id) => tx('readwrite', (s) => s.delete(id)).catch(() => {});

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
