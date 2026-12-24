import { BASE_HOBBIES } from './logic.js';
import { data, photo } from './store.js';

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const when = (ts) => (ts ? new Date(ts).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : 'whenever you like');
export const localInput = (ts) => new Date(ts - new Date(ts).getTimezoneOffset() * 60000).toISOString().slice(0, 16);

export const head = (eyebrow, title, sub = '') => `<header class="stack tight"><span class="eyebrow">${eyebrow}</span><h1>${title}</h1>${sub ? `<p class="muted">${sub}</p>` : ''}</header>`;

export const questCard = (q) => `<a class="card lift" href="#quest/${esc(q.id)}"><span class="eyebrow">${q.hobby ? `#${esc(q.hobby)}` : '#quest'}</span><h2 class="title">${esc(q.title)}</h2><p class="muted">${q.status === 'done' ? `done · ${when(q.doneAt)}` : when(q.at)}</p></a>`;

/* "3h ago", "yesterday", "5 days ago", then the date */
export function ago(ts, now = Date.now()) {
  const mins = Math.max(0, Math.round((now - ts) / 60000));
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days === 1) return 'yesterday';
  if (days < 7) return `${days} days ago`;
  return new Date(ts).toLocaleDateString([], { day: 'numeric', month: 'short', ...(new Date(ts).getFullYear() !== new Date(now).getFullYear() ? { year: 'numeric' } : {}) });
}

const TINTS = ['pink', 'beige', 'rose'];
const tint = (s) => TINTS[[...s].reduce((n, c) => n + c.charCodeAt(0), 0) % TINTS.length];

/* one shared quest, laid out like a post */
export const postCard = (p, me) => {
  const name = p.user_id === me ? 'you' : p.author_name || 'a quester';
  const done = new Date(p.done_at).getTime();
  const pics = p.photos.slice(0, 6);
  return `<article class="post">
  <header class="post-head"><span class="face ${tint(p.user_id)}" aria-hidden="true">${esc(name[0].toUpperCase())}</span>
    <span class="who"><b>${esc(name)}</b><time datetime="${esc(p.done_at)}" title="${esc(when(done))}">${ago(done)}</time></span>
    ${p.hobby ? `<span class="tag">#${esc(p.hobby)}</span>` : ''}</header>
  ${pics.length
    ? `<div class="frame"><div class="gallery" tabindex="0" aria-label="${pics.length} photo${pics.length > 1 ? 's' : ''}">${pics.map((id) => `<figure class="photo" data-shared="${esc(`${p.user_id}/${id}`)}"></figure>`).join('')}</div>${pics.length > 1 ? `<span class="count">1/${pics.length}</span>` : ''}</div>
       ${pics.length > 1 ? `<div class="dots" aria-hidden="true">${pics.map((_, i) => `<i class="${i ? '' : 'on'}"></i>`).join('')}</div>` : ''}`
    : '<div class="art" aria-hidden="true">✦</div>'}
  <p class="caption"><b>${esc(name)}</b> ${esc(p.title)}</p>
  <p class="done">quest done ✦ ${esc(when(done))}</p></article>`;
};

/* photos load after the page is drawn */
export const photoSlot = (id) => `<figure class="photo" data-photo="${esc(id)}"></figure>`;
export function loadPhotos(root) {
  $$('[data-photo]', root).forEach(async (el) => {
    const id = el.dataset.photo;
    const url = id.startsWith('data:') ? id : await photo(id);
    if (!url) { el.textContent = 'photo missing'; return; }
    const img = document.createElement('img');
    img.src = url;
    img.alt = 'journal photo';
    el.prepend(img);
  });
}

export function hobbyPicker(root, selected, onChange) {
  const draw = () => {
    const all = [...new Set([...BASE_HOBBIES, ...data.hobbies, ...selected])];
    root.innerHTML = `<div class="chips">${all.map((h) => `<button type="button" class="btn ${selected.has(h) ? '' : 'dark'}" aria-pressed="${selected.has(h)}" data-h="${esc(h)}">${esc(h)}</button>`).join('')}</div>
      <div class="inline"><input aria-label="add your own hobby" placeholder="add your own" maxlength="40"><button type="button" class="btn light" data-add>add</button></div>`;
    $$('[data-h]', root).forEach((b) => {
      b.onclick = () => {
        const h = b.dataset.h;
        if (selected.has(h)) selected.delete(h); else selected.add(h);
        draw();
        onChange?.();
      };
    });
    const input = $('input', root);
    const add = () => {
      const n = input.value.trim().toLowerCase();
      if (!n) return;
      selected.add(n);
      draw();
      onChange?.();
    };
    $('[data-add]', root).onclick = add;
    input.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } };
  };
  draw();
}
