'use strict';

/* ---------- saved data (this browser only) ---------- */
const KEY = 'questation';
const blank = () => ({ ready: false, name: '', about: '', hobbies: [], past: [], quests: [] });
let data = blank();
try { data = { ...data, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { /* unreadable: start fresh */ }
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(data)); return true; }
  catch { alert('This browser is out of space, so the last change was not saved. Try removing some photos.'); return false; }
}

/* ---------- small helpers ---------- */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const view = $('#view');
const go = (hash) => { if (location.hash === hash) render(); else location.hash = hash; };
const quest = (id) => data.quests.find((q) => q.id === id);
const isToday = (ts) => ts && new Date(ts).toDateString() === new Date().toDateString();
const when = (ts) => ts ? new Date(ts).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : 'whenever you like';
const isMissed = (q) => q.status === 'upcoming' && q.at && q.at < Date.now();
const localInput = (ts) => { const d = new Date(ts - new Date(ts).getTimezoneOffset() * 60000); return d.toISOString().slice(0, 16); };

const BASE_HOBBIES = ['drawing', 'painting', 'reading', 'running', 'food exploration', 'videography'];
const GUESS = [
  [/\b(draw|drawing|sketch)/i, 'drawing'], [/\bpaint/i, 'painting'], [/\b(read|reading|book)/i, 'reading'],
  [/\b(run|running|jog|\d+\s?km)/i, 'running'], [/\b(food|eat|restaurant|cafe|café|cuisine|dish)/i, 'food exploration'],
  [/\b(video|film|reel)/i, 'videography'],
];
const guessHobby = (text) => (GUESS.find(([re]) => re.test(text)) || [])[1] || '';
function addHobby(name) {
  const n = name.trim().toLowerCase();
  if (n && !data.hobbies.includes(n)) data.hobbies.push(n);
  return n;
}

/* ---------- navigation ---------- */
const LOGO = '<a class="logo" href="#home">queST<i>ation</i></a>';
function nav(page) {
  const el = $('#nav');
  if (!data.ready) { el.innerHTML = ''; return; }
  const tabs = [['home', 'home'], ['plan', '+ quest'], ['quests', 'quests'], ['profile', 'profile']];
  el.innerHTML = `<div class="topbar">${LOGO}<nav class="tabs" aria-label="main">${tabs.map(([p, t]) =>
    `<a href="#${p}" ${p === page ? 'aria-current="page"' : ''}>${t}</a>`).join('')}</nav></div>`;
}

/* ---------- shared pieces ---------- */
function hobbyPicker(root, selected, onChange) {
  const draw = () => {
    const all = [...new Set([...BASE_HOBBIES, ...data.hobbies, ...selected])];
    root.innerHTML = `<div class="chips">${all.map((h) => `<button type="button" class="btn ${selected.has(h) ? '' : 'dark'}" aria-pressed="${selected.has(h)}" data-h="${esc(h)}">${esc(h)}</button>`).join('')}</div>
      <div class="inline"><input aria-label="add your own hobby" placeholder="add your own"><button type="button" class="btn light" data-add>add</button></div>`;
    $$('[data-h]', root).forEach((b) => b.onclick = () => { const h = b.dataset.h; if (selected.has(h)) selected.delete(h); else selected.add(h); draw(); onChange?.(); });
    const input = $('input', root);
    const add = () => { const n = input.value.trim().toLowerCase(); if (!n) return; selected.add(n); draw(); onChange?.(); };
    $('[data-add]', root).onclick = add;
    input.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } };
  };
  draw();
}
const questCard = (q) => `<a class="card" href="#quest/${q.id}"><span class="eyebrow">${q.hobby ? '#' + esc(q.hobby) : '#quest'}</span><h2 class="title">${esc(q.title)}</h2><p class="muted">${q.status === 'done' ? 'done · ' + when(q.doneAt) : when(q.at)}</p></a>`;
const thumbs = (photos) => photos.map((p) => `<img src="${p}" alt="journal photo">`).join('');

/* ---------- screens ---------- */
let curtainShown = false;
const screens = {
  welcome() {
    view.innerHTML = `<div class="cols" style="min-height:80vh">
      <section class="stack" style="justify-content:center"><span class="eyebrow">#welcome</span><h1 style="font-size:clamp(56px,9vw,96px)">queST<i style="color:var(--pink)">ation</i></h1>
        <p class="muted">a few things about you, then your first quest.</p><div><a class="btn" href="#hobbies">let us begin</a></div></section>
      <section class="card pink" style="justify-content:flex-end;min-height:300px"><h1><i>i grant myself</i><br>complete permission</h1></section></div>`;
    if (!curtainShown) { curtainShown = true; view.insertAdjacentHTML('beforeend', '<div class="curtain" aria-hidden="true"></div>'); }
  },

  hobbies() {
    view.innerHTML = `<div class="cols"><section class="stack"><span class="eyebrow">#questation · 1 of 2</span><h1>what do you <i>love</i> doing?</h1><p class="muted">pick all that feel like you</p></section>
      <section class="card"><div id="picker" class="stack"></div><label>tell me more about them<textarea id="about" placeholder="since when, how often, anything..."></textarea></label><button class="btn" id="next">next</button></section></div>`;
    const selected = new Set(data.hobbies);
    hobbyPicker($('#picker'), selected);
    $('#about').value = data.about;
    $('#next').onclick = () => { data.hobbies = [...selected]; data.about = $('#about').value.trim(); save(); go('#past'); };
  },

  past() {
    view.innerHTML = `<div class="cols"><section class="stack"><span class="eyebrow">#questation · 2 of 2</span><h1>any quests you have <i>already done?</i></h1><p class="muted">totally optional</p></section>
      <section class="card"><label>a past quest<textarea class="p" placeholder="for example: painted something i was proud of"></textarea></label><label>another one<textarea class="p" placeholder="another one, if you like"></textarea></label>
      <div class="row"><button class="btn" id="enter">save and enter</button><button class="btn dark" id="skip">skip for now</button></div></section></div>`;
    const finish = (keep) => {
      if (keep) data.past = $$('.p').map((t) => t.value.trim()).filter(Boolean);
      data.ready = true; save(); go('#home');
    };
    $('#enter').onclick = () => finish(true);
    $('#skip').onclick = () => finish(false);
  },

  home() {
    const upcoming = data.quests.filter((q) => q.status === 'upcoming').sort((a, b) => (a.at || Infinity) - (b.at || Infinity));
    const journal = data.quests.filter((q) => q.status === 'done' || q.photos.length).sort((a, b) => (b.doneAt || b.made) - (a.doneAt || a.made));
    const next = upcoming[0];
    view.innerHTML = `<div class="stack"><span class="eyebrow">#home</span><h1>today is <i>yours${data.name ? ', ' + esc(data.name) : ''}</i></h1><p class="muted">i grant myself complete permission</p>
      <div class="cols">
        ${next ? `<a class="card beige" href="#quest/${next.id}" style="min-height:240px"><span class="eyebrow push">your next quest</span><h1 class="title" style="font-size:36px">${esc(next.title)}</h1><p>${when(next.at)}</p></a>`
      : `<section class="card beige" style="min-height:240px"><span class="eyebrow push">no quest waiting</span><h2>what would you love to do?</h2><div><a class="btn dark" href="#plan">tell me a quest</a></div></section>`}
        <section class="card"><h2>your journal</h2>${journal.length ? `<ul class="list">${journal.slice(0, 5).map((q) => `<li><a href="#quest/${q.id}">${esc(q.title)}</a><span class="muted">${q.status === 'done' ? 'done' : 'in progress'}</span></li>`).join('')}</ul><div class="photos">${thumbs(journal.flatMap((q) => q.photos).slice(0, 6))}</div>` : '<p class="muted">your finished quests and photos will live here. just for you.</p>'}</section>
      </div></div>`;
  },

  plan() {
    view.innerHTML = `<section class="card chat"><span class="eyebrow">#new quest</span><h1>tell me a <i>quest</i></h1><div class="stack push" id="log" aria-live="polite"></div><div id="reply"></div></section>`;
    const log = $('#log'), reply = $('#reply');
    const draft = { title: '', where: '', around: '', at: 0 };
    const say = (text, me) => { log.insertAdjacentHTML('beforeend', `<div class="bubble ${me ? 'me' : ''}">${esc(text)}</div>`); reply.scrollIntoView({ block: 'end' }); };

    function ask(question, { placeholder, choices = [], type = 'text', done }) {
      say(question);
      reply.innerHTML = `<div class="stack">${choices.length ? `<div class="chips">${choices.map((c, i) => `<button type="button" class="btn dark" data-c="${i}">${esc(c[0])}</button>`).join('')}</div>` : ''}
        ${placeholder || type !== 'text' ? `<form class="inline"><input type="${type}" aria-label="your answer" placeholder="${esc(placeholder || '')}" ${type === 'datetime-local' ? `min="${localInput(Date.now())}"` : ''}><button class="btn">send</button></form>` : ''}</div>`;
      $$('[data-c]', reply).forEach((b) => b.onclick = () => { const [label, value] = choices[b.dataset.c]; say(label, true); done(value); });
      const form = $('form', reply);
      if (form) form.onsubmit = (e) => {
        e.preventDefault();
        const value = $('input', form).value.trim();
        if (!value) return;
        say(type === 'datetime-local' ? when(new Date(value).getTime()) : value, true);
        done(value);
      };
      $('input', reply)?.focus({ preventScroll: true });
    }

    const askTitle = () => ask('hey! what do you wanna do?', { placeholder: 'i wanna go for a 5 km run', done: (v) => {
      draft.title = v.replace(/^i\s*(wanna|want to|would like to)\s+/i, '').replace(/^go for\s+(a\s+|an\s+)?/i, '') || v;
      askWhere();
    } });
    const askWhere = () => ask('love that. where do you wanna do it?', { placeholder: 'a place, or anywhere', choices: [['not sure yet', '']], done: (v) => { draft.where = v; askAround(); } });
    const askAround = () => ask('wanna pair it with something around there?', { placeholder: 'or type your own idea', choices: [['a café after', 'a café after'], ['somewhere to hang out', 'somewhere to hang out after'], ['just the quest', '']], done: (v) => { draft.around = v; askWhen(); } });
    const tomorrow = () => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(10, 0, 0, 0); return d.getTime(); };
    const askWhen = () => ask('when should we do it?', { choices: [['in two hours', Date.now() + 7200000], ['tomorrow, 10 am', tomorrow()], ['whenever', 0]], type: 'datetime-local', done: (v) => {
      draft.at = typeof v === 'number' ? v : new Date(v).getTime();
      create();
    } });

    function create() {
      const q = { id: uid(), made: Date.now(), title: draft.title, where: draft.where, around: draft.around, at: draft.at, hobby: '', status: 'upcoming', doneAt: 0, photos: [] };
      data.quests.push(q); save();
      say(`done! i made a quest: ${q.title}`);
      const guess = guessHobby(q.title);
      const finish = (hobby) => { if (hobby) { q.hobby = addHobby(hobby); save(); } go('#quest/' + q.id); };
      if (guess && data.hobbies.includes(guess)) finish(guess);
      else if (guess) ask(`should i add ${guess} to your hobbies?`, { choices: [['yes, add it', guess], ['not now', '']], done: finish });
      else ask('is this part of a hobby? name it and i will track it.', { placeholder: 'hobby name', choices: [['not now', '']], done: finish });
    }
    askTitle();
  },

  quest(id) {
    const q = quest(id);
    if (!q) { go('#quests'); return; }
    const steps = [q.where ? `head to ${q.where}` : 'pick your spot', q.title, q.around].filter(Boolean);
    const inHobby = q.hobby ? data.quests.filter((x) => x.hobby === q.hobby && x.status === 'done').sort((a, b) => b.doneAt - a.doneAt) : [];
    const search = q.where ? `https://www.google.com/maps/search/${encodeURIComponent('cafés and places to hang out near ' + q.where)}` : '';
    const actions = q.status === 'done' ? `<h2>you did it ✦</h2><a class="btn dark push" href="#quests">see my quests</a>`
      : q.status === 'deleted' ? `<h2>resting for now</h2><button class="btn dark push" data-act="revive">revive it</button>`
      : `<h2>done with it?</h2><div class="stack push"><button class="btn dark" data-act="done">i did it</button><button class="btn light" data-act="later">not today</button></div>`;
    view.innerHTML = `<div class="stack"><a href="#quests" class="eyebrow">‹ back to quests</a><span class="eyebrow">${q.hobby ? '#' + esc(q.hobby) + ' · ' : ''}${when(q.at)}</span><h1 class="title">${esc(q.title)}</h1>
      <div class="cols">
        <section class="card"><h2>the plan</h2><ul class="list">${steps.map((s, i) => `<li><span class="num">0${i + 1}</span>${esc(s)}</li>`).join('')}</ul>
          ${search ? `<a class="btn line push" href="${search}" target="_blank" rel="noopener noreferrer">find places around it</a>` : ''}</section>
        <section class="card"><h2>journal</h2><p class="muted">just for you</p><div class="photos">${thumbs(q.photos)}</div><label class="btn line push">+ add photos<input type="file" id="photo" accept="image/*" multiple hidden></label></section>
        <section class="card pink">${actions}
          ${q.hobby ? `<div class="card" style="padding:16px;color:var(--beige)"><h2>${esc(q.hobby)} tracker</h2><p class="muted">${inHobby.length} done${inHobby.some((x) => isToday(x.doneAt)) ? ' · bonus today ✦' : ''}</p><ul class="list">${inHobby.map((x) => `<li>${esc(x.title)}</li>`).join('') || '<li class="muted">your first one is waiting</li>'}</ul></div>` : ''}
          ${q.status !== 'deleted' ? '<button class="btn line" data-act="delete">delete quest</button>' : ''}</section>
      </div></div>`;
    $$('[data-act]').forEach((b) => b.onclick = () => {
      const act = b.dataset.act;
      if (act === 'later') { go('#missed/' + q.id); return; }
      if (act === 'done') { q.status = 'done'; q.doneAt = Date.now(); }
      if (act === 'delete') q.status = 'deleted';
      if (act === 'revive') { q.status = 'upcoming'; if (q.at < Date.now()) q.at = 0; }
      save(); render();
    });
    $('#photo').onchange = async (e) => {
      for (const file of e.target.files) {
        try { q.photos.push(await shrink(file)); } catch { alert(`Could not read ${file.name} as a picture.`); continue; }
        if (!save()) { q.photos.pop(); break; }
      }
      render();
    };
  },

  missed(id) {
    const q = quest(id);
    if (!q || q.status !== 'upcoming') { go('#home'); return; }
    view.innerHTML = `<div class="cols" style="min-height:70vh"><section class="stack" style="justify-content:center"><span class="eyebrow">#questation</span><h1>still here <i>for you</i></h1><p class="title">${esc(q.title)}</p></section>
      <section class="card pink" style="border-radius:220px 220px 24px 24px;padding:80px 32px 32px;justify-content:flex-end"><h1><i>hey you,</i><br>no rush at all.</h1><p>your quest is still waiting, whenever you are.</p>
        <button class="btn dark" data-act="delay">delay it a bit</button><button class="btn light" data-act="schedule">schedule for later</button>
        <form class="inline" id="sched" hidden><input type="datetime-local" aria-label="new date and time" min="${localInput(Date.now())}" required><button class="btn dark">set</button></form>
        <button class="btn line" data-act="delete">delete it</button><button class="btn line" data-act="done">i already did it</button><p>you can revive a deleted quest any time</p></section></div>`;
    $$('[data-act]').forEach((b) => b.onclick = () => {
      const act = b.dataset.act;
      if (act === 'schedule') { $('#sched').hidden = false; $('#sched input').focus(); return; }
      if (act === 'delay') q.at = Date.now() + 7200000;
      if (act === 'delete') q.status = 'deleted';
      if (act === 'done') { q.status = 'done'; q.doneAt = Date.now(); }
      save(); go(act === 'done' ? '#quest/' + q.id : '#quests');
    });
    $('#sched').onsubmit = (e) => { e.preventDefault(); q.at = new Date($('#sched input').value).getTime(); save(); go('#quests'); };
  },

  quests(tab = 'upcoming') {
    const list = data.quests.filter((q) => q.status === tab);
    const empty = { upcoming: 'nothing waiting. tell me a quest when you feel like it.', done: 'your first finished quest will show up here.', deleted: 'nothing here.' }[tab];
    const progress = tab === 'done' ? data.hobbies.map((h) => {
      const items = data.quests.filter((q) => q.hobby === h && q.status === 'done').sort((a, b) => b.doneAt - a.doneAt);
      return `<section class="card"><h2>${esc(h)}</h2><p class="eyebrow">${items.length} done${items.some((q) => isToday(q.doneAt)) ? ' · bonus today ✦' : ''}</p><ul class="list">${items.map((q) => `<li><a href="#quest/${q.id}">${esc(q.title)}</a></li>`).join('')}</ul></section>`;
    }).join('') : '';
    view.innerHTML = `<div class="stack"><span class="eyebrow">#quests</span><h1>my <i>quests</i></h1>
      <div class="row">${['upcoming', 'done', 'deleted'].map((t) => `<a class="btn ${t === tab ? '' : 'dark'}" href="#quests/${t}">${t}</a>`).join('')}</div>
      <div class="cols">${list.map(questCard).join('') || `<p class="muted">${empty}</p>`}</div>
      ${progress ? `<h2>your progress, hobby by hobby</h2><div class="cols">${progress}</div>` : ''}
      ${tab === 'done' && data.past.length ? `<section class="card"><h2>from before questation</h2><ul class="list">${data.past.map((p) => `<li>${esc(p)}</li>`).join('')}</ul></section>` : ''}</div>`;
  },

  profile() {
    view.innerHTML = `<div class="stack"><span class="eyebrow">#profile</span><h1><i>you</i></h1><div class="cols">
      <section class="card"><label>name<input id="name" placeholder="your name"></label><label>about me and my hobbies<textarea id="about" placeholder="a line about you"></textarea></label></section>
      <section class="card"><h2>my hobbies</h2><div id="picker" class="stack"></div></section></div>
      <div class="row"><button class="btn" id="saveme">save changes</button><span role="status" id="saved" class="muted"></span></div></div>`;
    $('#name').value = data.name; $('#about').value = data.about;
    const selected = new Set(data.hobbies);
    hobbyPicker($('#picker'), selected, () => { $('#saved').textContent = 'not saved yet'; });
    $('#saveme').onclick = () => { data.name = $('#name').value.trim(); data.about = $('#about').value.trim(); data.hobbies = [...selected]; if (save()) $('#saved').textContent = 'saved ✦'; };
  },
};

/* photos are shrunk before saving so they fit in browser storage */
async function shrink(file) {
  const bitmap = await createImageBitmap(file);
  const k = Math.min(1, 900 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * k); canvas.height = Math.round(bitmap.height * k);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', .72);
}

/* ---------- router ---------- */
const asked = new Set();
function render() {
  let [page, arg] = location.hash.slice(1).split('/');
  const onboarding = ['welcome', 'hobbies', 'past'];
  if (!data.ready && !onboarding.includes(page)) page = 'welcome';
  if (data.ready && (!screens[page] || onboarding.includes(page))) page = 'home';
  nav(page);
  view.classList.remove('enter'); void view.offsetWidth; view.classList.add('enter');
  screens[page](arg);
}
/* when a planned time has passed, ask once per visit */
function checkMissed() {
  if (!data.ready || /^#(plan|missed)/.test(location.hash)) return;
  const q = data.quests.find((x) => isMissed(x) && !asked.has(x.id + x.at));
  if (q) { asked.add(q.id + q.at); go('#missed/' + q.id); }
}
addEventListener('hashchange', () => { render(); scrollTo(0, 0); });
render();
checkMissed();
setInterval(() => { if (!document.activeElement?.matches('input, textarea')) checkMissed(); }, 30000);

/* ---------- sparkle cursor (mouse only) ---------- */
if (matchMedia('(pointer: fine)').matches) {
  const dots = [[20, 20, 4.2]];
  for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (const [d, r] of [[7, 2.8], [12.5, 1.9], [17.5, 1.1]]) dots.push([20 + x * d, 20 + y * d, r]);
  for (const [x, y] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) dots.push([20 + x * 5.5, 20 + y * 5.5, 1.3]);
  const spark = document.createElement('div');
  spark.className = 'spark'; spark.setAttribute('aria-hidden', 'true');
  spark.innerHTML = `<svg width="24" height="24" viewBox="0 0 40 40">${dots.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('')}</svg>`;
  document.body.append(spark);
  document.documentElement.classList.add('has-spark');
  let hot = false, down = false;
  const shape = () => { spark.firstChild.style.transform = down ? 'rotate(45deg) scale(.7)' : hot ? 'rotate(45deg) scale(1.3)' : 'none'; };
  addEventListener('pointermove', (e) => {
    spark.style.opacity = '1';
    spark.style.transform = `translate3d(${e.clientX - 12}px, ${e.clientY - 12}px, 0)`;
    hot = !!e.target.closest?.('a, button, .btn'); shape();
  });
  addEventListener('pointerdown', () => { down = true; shape(); });
  addEventListener('pointerup', () => { down = false; shape(); });
  document.documentElement.addEventListener('mouseleave', () => { spark.style.opacity = '0'; });
}
