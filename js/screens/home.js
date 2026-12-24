import { data, newQuest } from '../store.js';
import { ideasFor, pick, freeSlots } from '../logic.js';
import { feed } from '../services.js';
import { $, esc, when, head, postCard, photoSlot, loadPhotos } from '../ui.js';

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
        : '<p class="muted">your finished quests and photos will live here. just for you.</p>'}</section>
    </div>
    <h2>from your people</h2><p class="muted">sample posts. friends arrive when accounts are added.</p>
    <div class="cols">${feed.friends().map(postCard).join('')}</div></div>`;

  const showIdea = () => {
    $('#idea', view).textContent = idea.title;
    $('#slot', view).textContent = slot ? `you look free ${when(slot)}` : data.calendar ? 'no free hour found this week' : '';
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
}

export function explore(view) {
  view.innerHTML = `<div class="stack">${head('#explore', '<i>explore</i>', 'what other people are up to')}
    <p class="notice">these are sample posts. real people appear here when accounts are added, and your journal stays private.</p>
    <div class="cols">${feed.explore().map(postCard).join('')}</div></div>`;
}
