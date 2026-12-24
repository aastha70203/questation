import { data, save, newQuest, addHobby } from '../store.js';
import { titleFrom, guessHobby } from '../logic.js';
import { planner } from '../services.js';
import { $, $$, esc, when, localInput } from '../ui.js';

export function plan(view, arg, go) {
  view.innerHTML = '<section class="card chat"><span class="eyebrow">#new quest</span><h1>tell me a <i>quest</i></h1><div class="stack push" id="log" aria-live="polite"></div><div id="reply"></div></section>';
  const log = $('#log', view);
  const reply = $('#reply', view);
  const draft = { title: '', where: '', around: '', at: 0, useLocation: false };
  const ask = planner.questions;
  const say = (text, me) => {
    log.insertAdjacentHTML('beforeend', `<div class="bubble ${me ? 'me' : ''}">${esc(text)}</div>`);
    reply.scrollIntoView({ block: 'nearest' });
  };

  /* choices are [label, value]; a value may be a function, worked out when pressed */
  function question(text, { placeholder = '', choices = [], type = 'text', done }) {
    say(text);
    const form = placeholder || type !== 'text';
    reply.innerHTML = `<div class="stack">${choices.length ? `<div class="chips">${choices.map((c, i) => `<button type="button" class="btn dark" data-c="${i}">${esc(c[0])}</button>`).join('')}</div>` : ''}
      ${form ? `<form class="inline"><input type="${type}" aria-label="your answer" placeholder="${esc(placeholder)}" maxlength="120" ${type === 'datetime-local' ? `min="${localInput(Date.now())}"` : ''}><button class="btn">send</button></form><p class="muted" id="oops" role="alert"></p>` : ''}</div>`;
    $$('[data-c]', reply).forEach((b) => {
      b.onclick = () => {
        const [label, value] = choices[b.dataset.c];
        say(label, true);
        done(typeof value === 'function' ? value() : value);
      };
    });
    const el = $('form', reply);
    if (!el) return;
    el.onsubmit = (e) => {
      e.preventDefault();
      let value = $('input', el).value.trim();
      if (!value) return;
      if (type === 'datetime-local') {
        value = new Date(value).getTime();
        if (!(value > Date.now())) { $('#oops', reply).textContent = 'pick a time that has not passed yet.'; return; }
        say(when(value), true);
      } else say(value, true);
      done(value);
    };
    $('input', reply).focus({ preventScroll: true });
  }

  const askTitle = () => question(ask.title, { placeholder: 'i wanna go for a 5 km run', done: (v) => { draft.title = titleFrom(v); askWhere(); } });
  const askWhere = () => question(ask.where, { placeholder: 'a place, or anywhere', choices: [['not sure yet', '']], done: (v) => { draft.where = v; askAround(); } });
  const askAround = () => question(ask.around, {
    placeholder: 'or type your own idea',
    choices: [['a café after', 'a café after'], ['somewhere to hang out', 'somewhere to hang out after'], ['just the quest', '']],
    done: (v) => { draft.around = v; if (draft.where) askLocation(); else askWhen(); },
  });
  const askLocation = () => question(ask.location, { choices: [['yes', true], ['no need', false]], done: (v) => { draft.useLocation = v; askWhen(); } });
  const tomorrow = () => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(10, 0, 0, 0); return d.getTime(); };
  const askWhen = () => question(ask.when, {
    type: 'datetime-local',
    choices: [['in two hours', () => Date.now() + 7200000], ['tomorrow, 10 am', tomorrow], ['whenever', 0]],
    done: (v) => { draft.at = v; create(); },
  });

  function create() {
    const q = newQuest(draft);
    say(`done! i made a quest: ${q.title}`);
    const finish = (hobby) => {
      if (hobby) { q.hobby = addHobby(hobby); save(); }
      go(`#quest/${q.id}`);
    };
    const guess = guessHobby(q.title);
    if (guess && data.hobbies.includes(guess)) finish(guess);
    else if (guess) question(`should i add ${guess} to your hobbies?`, { choices: [['yes, add it', guess], ['not now', '']], done: finish });
    else question(ask.hobby, { placeholder: 'hobby name', choices: [['not now', '']], done: finish });
  }

  askTitle();
}
