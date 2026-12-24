import { data } from '../store.js';
import { hobbyHistory, sameDay } from '../logic.js';
import { esc, when, head, questCard } from '../ui.js';

const TABS = ['upcoming', 'done', 'deleted'];
const EMPTY = { upcoming: 'nothing waiting. tell me a quest when you feel like it.', done: 'your first finished quest will show up here.', deleted: 'nothing here.' };

/* one card per hobby, with its own timeline */
function progress() {
  const hobbies = [...new Set([...data.hobbies, ...data.quests.filter((q) => q.status === 'done' && q.hobby).map((q) => q.hobby)])];
  if (!hobbies.length) return '';
  return `<h2>your progress, hobby by hobby</h2><div class="cols">${hobbies.map((h) => {
    const items = hobbyHistory(data.quests, h);
    const year = items.filter((q) => new Date(q.doneAt).getFullYear() === new Date().getFullYear()).length;
    return `<section class="card"><h2>${esc(h)}</h2><p class="eyebrow">${year} this year${items.some((q) => sameDay(q.doneAt, Date.now())) ? ' · bonus today ✦' : ''}</p>
      <ol class="list">${items.map((q) => `<li><a href="#quest/${esc(q.id)}">${esc(q.title)}</a><span class="muted">${when(q.doneAt)}</span></li>`).join('')}</ol></section>`;
  }).join('')}</div>`;
}

export function quests(view, arg) {
  const tab = TABS.includes(arg) ? arg : 'upcoming';
  const list = data.quests.filter((q) => q.status === tab).sort((a, b) => (tab === 'done' ? b.doneAt - a.doneAt : (a.at || Infinity) - (b.at || Infinity)));
  view.innerHTML = `<div class="stack">${head('#quests', 'my <i>quests</i>')}
    <div class="row">${TABS.map((t) => `<a class="btn ${t === tab ? '' : 'dark'}" href="#quests/${t}" ${t === tab ? 'aria-current="true"' : ''}>${t}</a>`).join('')}</div>
    <div class="cols">${list.map(questCard).join('') || `<p class="muted">${EMPTY[tab]}</p>`}</div>
    ${tab === 'done' ? progress() : ''}
    ${tab === 'done' && data.past.length ? `<section class="card"><h2>from before questation</h2><ul class="list">${data.past.map((p) => `<li>${esc(p)}</li>`).join('')}</ul></section>` : ''}</div>`;
}
