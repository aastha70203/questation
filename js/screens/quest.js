import { data, save, quest, markDone, addPhoto, removePhoto } from '../store.js';
import { hobbyHistory, sameDay, calendarLink, pick, KIND_MESSAGES } from '../logic.js';
import { $, $$, esc, when, localInput, photoSlot, loadPhotos } from '../ui.js';

const clock = (ts) => new Date(ts).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const outLink = (href, text) => `<a class="btn line" href="${esc(href)}" target="_blank" rel="noopener noreferrer">${text}</a>`;

/* asks for location only here, on a quest that was marked as needing it */
function checkIn(q, status, redraw) {
  if (!navigator.geolocation) { status.textContent = 'this browser cannot share a location.'; return; }
  status.textContent = 'finding you...';
  navigator.geolocation.getCurrentPosition(
    () => { q.checkedInAt = Date.now(); save(); redraw(); }, // the position itself is not stored
    () => { status.textContent = 'no location shared. you can still press "i did it".'; },
    { timeout: 15000, maximumAge: 60000 },
  );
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
      ? `<p class="notice">your location check-in shows you were out at ${clock(q.checkedInAt)}. did you do it?</p>`
      : '<button class="btn line" data-act="checkin">i am here: check in</button><p role="status" id="where"></p>'
    : '';
  const actions = q.status === 'done'
    ? '<h2>you did it ✦</h2><a class="btn dark push" href="#quests/done">see my progress</a>'
    : q.status === 'deleted'
      ? '<h2>resting for now</h2><button class="btn dark push" data-act="revive">revive it</button>'
      : `<h2>done with it?</h2><div class="stack push">${checkin}<button class="btn dark" data-act="done">${q.checkedInAt ? 'yes, i did it' : 'i did it'}</button><button class="btn light" data-act="later">not today</button></div>`;

  view.innerHTML = `<div class="stack"><a href="#quests" class="eyebrow">‹ back to quests</a><span class="eyebrow">${q.hobby ? `#${esc(q.hobby)} · ` : ''}${when(q.at)}</span><h1 class="title">${esc(q.title)}</h1>
    <div class="cols">
      <section class="card"><h2>the plan</h2><ol class="list">${steps.map((s, i) => `<li><span class="num">0${i + 1}</span>${esc(s)}</li>`).join('')}</ol>
        <div class="stack push">${search ? outLink(search, 'find places around it') : ''}${open && q.at > Date.now() ? outLink(calendarLink(q), 'add to google calendar') : ''}</div></section>
      <section class="card"><h2>journal</h2><p class="muted">just for you</p><div class="photos">${q.photos.map((p, i) => `<div>${photoSlot(p)}<button class="remove" data-remove="${i}" aria-label="remove photo ${i + 1}">remove</button></div>`).join('')}</div>
        <p role="status" class="muted" id="busy"></p><button class="btn line push" id="add">+ add photos</button><input type="file" id="file" accept="image/*" multiple hidden></section>
      <section class="card pink">${actions}
        ${q.hobby ? `<div class="card inset"><h2>${esc(q.hobby)} tracker</h2><p class="muted">${history.length} done${history.some((x) => sameDay(x.doneAt, Date.now())) ? ' · bonus today ✦' : ''}</p><ul class="list">${history.map((x) => `<li><a href="#quest/${esc(x.id)}">${esc(x.title)}</a></li>`).join('') || '<li class="muted">your first one is waiting</li>'}</ul></div>` : ''}
        ${q.status !== 'deleted' ? '<button class="btn line" data-act="delete">delete quest</button>' : ''}</section>
    </div></div>`;

  $$('[data-act]', view).forEach((b) => {
    b.onclick = () => {
      const act = b.dataset.act;
      if (act === 'later') { go(`#missed/${q.id}`); return; }
      if (act === 'checkin') { checkIn(q, $('#where', view), redraw); return; }
      if (act === 'done') markDone(q);
      if (act === 'delete') q.status = 'deleted';
      if (act === 'revive') { q.status = 'upcoming'; q.checkedInAt = 0; if (q.at < Date.now()) q.at = 0; }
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
      const [gone] = q.photos.splice(Number(b.dataset.remove), 1);
      removePhoto(gone);
      save();
      redraw();
    };
  });
  loadPhotos(view);
}

export function missed(view, id, go) {
  const q = quest(id);
  if (!q || q.status !== 'upcoming') { go('#home'); return; }
  const [first, second] = pick(KIND_MESSAGES);
  view.innerHTML = `<div class="cols tall"><section class="stack centre"><span class="eyebrow">#questation</span><h1>still here <i>for you</i></h1><p class="title">${esc(q.title)}</p></section>
    <section class="card pink arch bottom"><h1><i>${first}</i><br>${second}</h1><p>your quest is still waiting, whenever you are.</p>
      ${q.checkedInAt ? `<p class="notice">your location check-in shows you were out at ${clock(q.checkedInAt)}. did you do it?</p>` : ''}
      <button class="btn dark" data-act="delay">delay it a bit</button><button class="btn light" data-act="schedule">schedule for later</button>
      <form class="inline" id="sched" hidden><input type="datetime-local" aria-label="new date and time" min="${localInput(Date.now())}" required><button class="btn dark">set</button></form><p role="alert" id="oops"></p>
      <button class="btn line" data-act="delete">delete it</button><button class="btn line" data-act="done">i already did it</button><p>you can revive a deleted quest any time</p></section></div>`;

  $$('[data-act]', view).forEach((b) => {
    b.onclick = () => {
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
    q.at = at;
    save();
    go('#quests');
  };
}
