import { BASE_HOBBIES } from './logic.js';
import { data, photo } from './store.js';

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const when = (ts) => (ts ? new Date(ts).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : 'whenever you like');
export const localInput = (ts) => new Date(ts - new Date(ts).getTimezoneOffset() * 60000).toISOString().slice(0, 16);

export const head = (eyebrow, title, sub = '') => `<header class="stack tight"><span class="eyebrow">${eyebrow}</span><h1>${title}</h1>${sub ? `<p class="muted">${sub}</p>` : ''}</header>`;

export const questCard = (q) => `<a class="card lift" href="#quest/${esc(q.id)}"><span class="eyebrow">${q.hobby ? `#${esc(q.hobby)}` : '#quest'}</span><h2 class="title">${esc(q.title)}</h2><p class="muted">${q.status === 'done' ? `done · ${when(q.doneAt)}` : when(q.at)}</p></a>`;

export const postCard = (p, me) => `<article class="card"><span class="eyebrow">${p.user_id === me ? 'you' : esc(p.author_name || 'a quester')}${p.hobby ? ` · #${esc(p.hobby)}` : ''}</span>
  ${p.photos.length ? `<div class="photos">${p.photos.slice(0, 4).map((id) => `<figure class="photo" data-shared="${esc(`${p.user_id}/${id}`)}"></figure>`).join('')}</div>` : '<div class="art" aria-hidden="true">✦</div>'}
  <h2 class="title">${esc(p.title)}</h2><p class="muted">done ${when(new Date(p.done_at).getTime())}</p></article>`;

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
