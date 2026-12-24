import { data, newQuest } from '../store.js';
import { ideasFor, pick, freeSlots } from '../logic.js';
import { session } from '../cloud.js';
import { refreshIfOld } from '../calendarlink.js';
import { friendsFeed, exploreFeed, sharedPhoto } from '../social.js';
import { drawReactions } from '../reactions.js';
import { $, $$, esc, when, head, postCard, photoSlot, loadPhotos } from '../ui.js';

let idea;
let slot = 0;

function shuffle() {
  idea = pick(ideasFor(data.hobbies), idea);
  const slots = data.calendar ? freeSlots(data.calendar.busy) : [];
  slot = slots.length ? pick(slots, slot) : 0;
}

export function home(view, arg, go) {
  const upcoming = data.quests.filter((q) => q.status === 'upcoming').sort((a, b) => (a.at || Infinity) - (b.at || Infinity));
  const journal = data.quests.filter((q) => q.status !== 'deleted' && (q.status === 'done' || q.photos.length)).sort((a, b) => (b.doneAt || b.made) - (a.doneAt || a.made));
  const next = upcoming[0];
  if (!idea || (slot && slot < Date.now())) shuffle();

  view.innerHTML = `<div class="stack">${head('#home', `today is <i>yours${data.name ? `, ${esc(data.name)}` : ''}</i>`, 'i grant myself complete permission')}
    <div class="cols">
      ${next
        ? `<a class="card beige lift minh" href="#quest/${esc(next.id)}"><span class="eyebrow push">your next quest</span><h1 class="title medium">${esc(next.title)}</h1><p>${when(next.at)}</p></a>`
        : '<section class="card beige minh"><span class="eyebrow push">no quest waiting</span><h2>what would you love to do?</h2><div><a class="btn dark" href="#plan">tell me a quest</a></div></section>'}
      <section class="card pink minh" aria-live="polite"><span class="eyebrow">a random idea</span><h2 class="title" id="idea"></h2><p id="slot"></p>
        <div class="row push"><button class="btn dark" id="take">make it a quest</button><button class="btn light" id="again">another one</button></div></section>
      <section class="card"><h2>your journal</h2>${journal.length
        ? `<ul class="list">${journal.slice(0, 5).map((q) => `<li><a href="#quest/${esc(q.id)}">${esc(q.title)}</a><span class="muted">${q.status === 'done' ? 'done' : 'in progress'}</span></li>`).join('')}</ul><div class="photos">${journal.flatMap((q) => q.photos).slice(0, 6).map(photoSlot).join('')}</div>`
        : `<p class="muted">your finished quests and photos will live here.${session() ? ' friends see the finished ones.' : ' just for you.'}</p>`}</section>
    </div>
    <div class="row spread"><h2>from your people</h2><a class="btn line small" href="#people">friends</a></div>
    <div class="feed" id="feed" aria-live="polite"></div></div>`;

  const showIdea = () => {
    $('#idea', view).textContent = idea.title;
    const old = data.calendar && data.calendar.source !== 'link' && Date.now() - data.calendar.importedAt > 3 * 86400000 ? ' (your calendar is a few days old; add it again on your profile)' : '';
    $('#slot', view).textContent = (slot ? `you look free ${when(slot)}` : data.calendar ? 'no free hour found this week' : '') + old;
  };
  showIdea();
  $('#again', view).onclick = () => { shuffle(); showIdea(); };
  $('#take', view).onclick = () => {
    const at = slot > Date.now() ? slot : 0;
    const q = newQuest({ title: idea.title, hobby: data.hobbies.includes(idea.hobby) ? idea.hobby : '', at });
    idea = undefined;
    go(`#quest/${q.id}`);
  };
  loadPhotos(view);
  refreshIfOld().then((changed) => {
    if (!changed || !view.isConnected) return;
    const slots = freeSlots(data.calendar.busy);
    slot = slots.length ? pick(slots, slot) : 0;
    showIdea();
  });
  showFeed($('#feed', view), friendsFeed, 'nothing from friends yet. add someone on the friends page.');
}

/* draws shared quests; photos arrive one by one */
async function showFeed(box, load, empty) {
  if (!session()) {
    box.innerHTML = '<p class="muted">sign in on your profile to see this.</p>';
    return;
  }
  box.innerHTML = '<p class="muted">loading...</p>';
  let posts;
  try { posts = await load(); } catch (e) { box.innerHTML = `<p class="muted">could not load: ${esc(e.message)}</p>`; return; }
  if (!box.isConnected) return;
  box.innerHTML = posts.map((p) => postCard(p, session()?.id)).join('') || `<p class="muted">${empty}</p>`;
  $$('[data-shared]', box).forEach(async (el) => {
    const url = await sharedPhoto(el.dataset.shared);
    if (!url) { el.textContent = 'photo unavailable'; return; }
    const img = document.createElement('img');
    img.src = url;
    img.alt = 'shared quest photo';
    el.append(img);
  });
  drawReactions(box, posts);
  /* swipe through a post's photos; the dots and 1/2 follow along */
  $$('.gallery', box).forEach((g) => {
    const post = g.closest('.post');
    g.onscroll = () => {
      const i = Math.round(g.scrollLeft / g.clientWidth);
      $$('.dots i', post).forEach((d, n) => d.classList.toggle('on', n === i));
      const count = $('.count', post);
      if (count) count.textContent = `${i + 1}/${g.children.length}`;
    };
  });
}

export function explore(view) {
  view.innerHTML = `<div class="stack">${head('#explore', '<i>explore</i>', 'quests people chose to show everyone')}
    <div class="feed" id="feed" aria-live="polite"></div></div>`;
  showFeed($('#feed', view), exploreFeed, 'nothing here yet. finish a quest and tick "show on explore" to be the first.');
}
