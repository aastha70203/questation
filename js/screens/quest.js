import { data, save, quest, markDone, addPhoto, removePhoto } from '../store.js';
import { hobbyHistory, sameDay, calendarLink, pick, KIND_MESSAGES } from '../logic.js';
import { checkIn, locationAllowed } from '../checkin.js';
import { findSpots, nearby } from '../places.js';
import { session } from '../cloud.js';
import { $, $$, esc, when, localInput, photoSlot, loadPhotos } from '../ui.js';

const clock = (ts) => new Date(ts).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const checkedText = (q) => (q.verified
  ? `your location shows you were at ${esc(q.where)} at ${clock(q.checkedInAt)}. did you do it?`
  : `you checked in at ${clock(q.checkedInAt)}. i could not compare it with a place. did you do it?`);
const outLink = (href, text) => `<a class="btn line" href="${esc(href)}" target="_blank" rel="noopener noreferrer">${text}</a>`;

const autoChecked = new Set();

/* asks for location only here, on a quest that was marked as needing it */
async function pressCheckIn(q, status, redraw) {
  status.textContent = 'finding you...';
  try {
    const result = await checkIn(q);
    if (result.state === 'far') status.textContent = `you seem to be about ${result.km.toFixed(1)} km from ${result.name}. no rush; you can still press "i did it".`;
    else redraw();
  } catch { status.textContent = 'no location shared. you can still press "i did it".'; }
}

async function suggest(q, box, redraw) {
  box.textContent = 'looking around...';
  try {
    if (!q.spots?.length) { q.spots = await findSpots(q.where); save(); }
    if (!q.spots.length) { box.textContent = `i could not find "${q.where}" on the map. try the maps link below.`; return; }
    const places = await nearby(q.spots[0]);
    if (!places.length) { box.textContent = `no named cafés or parks found near ${q.spots[0].name}.`; return; }
    box.innerHTML = `<p class="muted">near ${esc(q.spots[0].name)}. tap one to add it to your plan.</p><div class="chips">${places.map((p, i) => `<button class="btn dark" data-place="${i}">${esc(p.name)} · ${esc(p.kind)}</button>`).join('')}</div><p class="muted">places © OpenStreetMap contributors</p>`;
    $$('[data-place]', box).forEach((b) => { b.onclick = () => { q.around = `then ${places[b.dataset.place].name}`; save(); redraw(); }; });
  } catch { box.textContent = 'the places service did not answer. try again in a minute.'; }
}

export function questPage(view, id, go, redraw) {
  const q = quest(id);
  if (!q) { go('#quests'); return; }
  const open = q.status === 'upcoming';
  const steps = [q.where ? `head to ${q.where}` : 'pick your spot', q.title, q.around].filter(Boolean);
  const history = q.hobby ? hobbyHistory(data.quests, q.hobby) : [];
  const search = q.where ? `https://www.google.com/maps/search/${encodeURIComponent(`cafés and places to hang out near ${q.where}`)}` : '';

  const checkin = open && q.useLocation
    ? q.checkedInAt
      ? `<p class="notice">${checkedText(q)}</p>`
      : '<button class="btn line" data-act="checkin">i am here: check in</button><p role="status" id="where"></p>'
    : '';
  const signedIn = Boolean(session());
  const sharing = signedIn
    ? `<p class="notice">shared with your friends, with its photos.${q.explore ? ' also on explore.' : ''}</p><button class="btn light" data-act="explore">${q.explore ? 'take it off explore' : 'also show on explore'}</button>`
    : '';
  const actions = q.status === 'done'
    ? `<h2>you did it ✦</h2>${sharing}<a class="btn dark push" href="#quests/done">see my progress</a>`
    : q.status === 'deleted'
      ? '<h2>resting for now</h2><button class="btn dark push" data-act="revive">revive it</button>'
      : `<h2>done with it?</h2><div class="stack push">${checkin}<button class="btn dark" data-act="done">${q.checkedInAt ? 'yes, i did it' : 'i did it'}</button><button class="btn light" data-act="later">not today</button></div>`;

  view.innerHTML = `<div class="stack"><a href="#quests" class="eyebrow">‹ back to quests</a><span class="eyebrow">${q.hobby ? `#${esc(q.hobby)} · ` : ''}${when(q.at)}</span><h1 class="title">${esc(q.title)}</h1>
    <div class="cols">
      <section class="card"><h2>the plan</h2><ol class="list">${steps.map((s, i) => `<li><span class="num">0${i + 1}</span>${esc(s)}</li>`).join('')}</ol>
        <div id="places" class="stack" aria-live="polite"></div>
        <div class="stack push">${search && open ? '<button class="btn" data-act="suggest">suggest places around it</button>' : ''}${search ? outLink(search, 'open in google maps') : ''}${open && q.at > Date.now() ? outLink(calendarLink(q), 'add to google calendar') : ''}</div></section>
      <section class="card"><h2>journal</h2><p class="muted">${!signedIn ? 'just for you' : q.status === 'done' ? 'your friends see these photos' : 'just for you until you finish it; then friends see these photos'}</p><div class="photos">${q.photos.map((p, i) => `<div>${photoSlot(p)}<button class="remove" data-remove="${i}" aria-label="remove photo ${i + 1}">remove</button></div>`).join('')}</div>
        <p role="status" class="muted" id="busy"></p><button class="btn line push" id="add">+ add photos</button><input type="file" id="file" accept="image/*" multiple hidden></section>
      <section class="card pink">${actions}
        ${q.hobby ? `<div class="card inset"><h2>${esc(q.hobby)} tracker</h2><p class="muted">${history.length} done${history.some((x) => sameDay(x.doneAt, Date.now())) ? ' · bonus today ✦' : ''}</p><ul class="list">${history.map((x) => `<li><a href="#quest/${esc(x.id)}">${esc(x.title)}</a></li>`).join('') || '<li class="muted">your first one is waiting</li>'}</ul></div>` : ''}
        ${q.status !== 'deleted' ? '<button class="btn line" data-act="delete">delete quest</button>' : ''}</section>
    </div></div>`;

  $$('[data-act]', view).forEach((b) => {
    b.onclick = () => {
      /* a sync may have swapped in a fresh copy since this page was drawn: always edit the current one */
      const q = quest(id);
      if (!q) { go('#quests'); return; }
      const act = b.dataset.act;
      if (act === 'later') { go(`#missed/${q.id}`); return; }
      if (act === 'checkin') { pressCheckIn(q, $('#where', view), redraw); return; }
      if (act === 'suggest') { suggest(q, $('#places', view), redraw); return; }
      if (act === 'explore') q.explore = !q.explore;
      if (act === 'done') markDone(q);
      if (act === 'delete') q.status = 'deleted';
      if (act === 'revive') { q.status = 'upcoming'; q.checkedInAt = 0; q.verified = false; if (q.at < Date.now()) q.at = 0; }
      save();
      redraw();
    };
  });

  const file = $('#file', view);
  $('#add', view).onclick = () => file.click();
  file.onchange = async () => {
    const files = [...file.files];
    $('#busy', view).textContent = 'adding...';
    for (const f of files) {
      try {
        const photoId = await addPhoto(f);
        quest(id).photos.push(photoId);
        if (!save()) break;
      } catch { alert(`Could not add ${f.name}. Is it a picture?`); }
    }
    redraw(id);
  };
  $$('[data-remove]', view).forEach((b) => {
    b.onclick = () => {
      if (!confirm('Remove this photo? It cannot be brought back.')) return;
      const q = quest(id);
      if (!q) return;
      const [gone] = q.photos.splice(Number(b.dataset.remove), 1);
      removePhoto(gone);
      save();
      redraw();
    };
  });
  loadPhotos(view);

  /* if location was already allowed, look without being asked, once */
  if (open && q.useLocation && q.where && !q.checkedInAt && q.at && q.at < Date.now() + 3600000 && !autoChecked.has(q.id)) {
    autoChecked.add(q.id);
    locationAllowed().then((ok) => (ok ? checkIn(quest(id) || q) : null)).then((r) => { if (r && r.state !== 'far' && view.isConnected) redraw(); }).catch(() => {});
  }
}

export function missed(view, id, go) {
  const q = quest(id);
  if (!q || q.status !== 'upcoming') { go('#home'); return; }
  const [first, second] = pick(KIND_MESSAGES);
  view.innerHTML = `<div class="cols tall"><section class="stack centre"><span class="eyebrow">#questation</span><h1>still here <i>for you</i></h1><p class="title">${esc(q.title)}</p></section>
    <section class="card pink arch bottom"><h1><i>${first}</i><br>${second}</h1><p>your quest is still waiting, whenever you are.</p>
      ${q.checkedInAt ? `<p class="notice">${checkedText(q)}</p>` : ''}
      <button class="btn dark" data-act="delay">delay it a bit</button><button class="btn light" data-act="schedule">schedule for later</button>
      <form class="inline" id="sched" hidden><input type="datetime-local" aria-label="new date and time" min="${localInput(Date.now())}" required><button class="btn dark">set</button></form><p role="alert" id="oops"></p>
      <button class="btn line" data-act="delete">delete it</button><button class="btn line" data-act="done">i already did it</button><p>you can revive a deleted quest any time</p></section></div>`;

  $$('[data-act]', view).forEach((b) => {
    b.onclick = () => {
      const q = quest(id);
      if (!q) { go('#quests'); return; }
      const act = b.dataset.act;
      if (act === 'schedule') { $('#sched', view).hidden = false; $('#sched input', view).focus(); return; }
      if (act === 'delay') q.at = Date.now() + 7200000;
      if (act === 'delete') q.status = 'deleted';
      if (act === 'done') markDone(q);
      save();
      go(act === 'done' ? `#quest/${q.id}` : '#quests');
    };
  });
  $('#sched', view).onsubmit = (e) => {
    e.preventDefault();
    const at = new Date($('#sched input', view).value).getTime();
    if (!(at > Date.now())) { $('#oops', view).textContent = 'pick a time that has not passed yet.'; return; }
    const q = quest(id);
    if (!q) { go('#quests'); return; }
    q.at = at;
    save();
    go('#quests');
  };
}
