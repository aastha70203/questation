import { data, save, newQuest, addHobby } from '../store.js';
import { readPlan, guessHobby } from '../logic.js';
import { planner } from '../services.js';
import { aiReady, setAi, askPlanner, draftFrom } from '../ai.js';
import { $, $$, esc, when, localInput } from '../ui.js';

export function plan(view, arg, go) {
  const ai = aiReady() && arg !== 'simple';
  view.innerHTML = `<section class="card chat"><div class="row spread"><span class="eyebrow">#new quest</span>${aiReady() ? `<a class="muted small-link" href="${ai ? '#plan/simple' : '#plan'}" id="mode">${ai ? 'use simple questions' : 'chat with the planner'}</a>` : ''}</div><h1>tell me a <i>quest</i></h1><div class="stack push" id="log" aria-live="polite"></div><div id="reply"></div></section>`;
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

  /* one sentence can answer several questions; only the rest get asked */
  const known = {};
  const usable = (at) => at !== null && at > Date.now();
  function next() {
    if (!known.where) return askWhere();
    if (!known.around) return askAround();
    if (draft.where && !known.location) return askLocation();
    if (!known.when) return askWhen();
    return create();
  }
  const askTitle = () => question(ask.title, {
    placeholder: 'try afghani food at Kabul Darbar tomorrow 7pm',
    done: (v) => {
      const p = readPlan(v);
      Object.assign(draft, { title: p.title, where: p.where, around: p.around });
      known.where = Boolean(p.where);
      known.around = Boolean(p.around);
      if (usable(p.at)) { draft.at = p.at; known.when = true; }
      const got = [p.where && `at ${p.where}`, known.when && when(draft.at), p.around].filter(Boolean);
      if (got.length) say(`got it: ${got.join(' · ')}`);
      next();
    },
  });
  const askWhere = () => question(ask.where, {
    placeholder: 'a place, or anywhere', choices: [['not sure yet', '']],
    done: (v) => {
      known.where = true;
      if (!v) { draft.where = ''; return next(); }
      const p = readPlan(v);
      draft.where = p.where || p.title;
      if (!known.when && usable(p.at)) { draft.at = p.at; known.when = true; say(`and ${when(p.at)}, noted.`); }
      next();
    },
  });
  const askAround = () => question(ask.around, {
    placeholder: 'or type your own idea',
    choices: [['a café after', 'a café after'], ['somewhere to hang out', 'somewhere to hang out after'], ['just the quest', '']],
    done: (v) => { draft.around = v; known.around = true; next(); },
  });
  const askLocation = () => question(ask.location, { choices: [['yes', true], ['no need', false]], done: (v) => { draft.useLocation = v; known.location = true; next(); } });
  const tomorrow = () => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(10, 0, 0, 0); return d.getTime(); };
  const askWhen = () => question(ask.when, {
    type: 'datetime-local',
    choices: [['in two hours', () => Date.now() + 7200000], ['tomorrow, 10 am', tomorrow], ['whenever', 0]],
    done: (v) => { draft.at = v; known.when = true; next(); },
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

  const mode = $('#mode', view);
  if (mode) mode.onclick = () => setAi(!ai);
  if (ai) chat(); else askTitle();

  /* the AI planner: free chat until it has a quest, then you confirm */
  function chat() {
    const messages = [];
    say(ask.title);
    reply.innerHTML = '<form class="inline"><input aria-label="your answer" placeholder="i wanna try afghani food" maxlength="400"><button class="btn">send</button></form><p class="muted" id="oops" role="alert"></p><div id="confirm"></div>';
    const form = $('form', reply);
    const input = $('input', form);
    const oops = $('#oops', reply);
    const confirmBox = $('#confirm', reply);
    messages.push({ role: 'assistant', content: ask.title });
    input.focus({ preventScroll: true });
    form.onsubmit = async (e) => {
      e.preventDefault();
      const text = input.value.trim();
      if (!text || form.dataset.busy) return;
      say(text, true);
      input.value = '';
      messages.push({ role: 'user', content: text });
      form.dataset.busy = '1';
      oops.textContent = 'thinking...';
      confirmBox.innerHTML = '';
      let out;
      try { out = await askPlanner(messages.slice(1)); } catch (error) {
        messages.pop();
        oops.innerHTML = `${esc(error.message || 'the planner is away')}. <a href="#plan/simple">use simple questions</a>`;
        delete form.dataset.busy;
        return;
      }
      delete form.dataset.busy;
      if (!view.isConnected) return;
      oops.textContent = '';
      say(out.reply);
      messages.push({ role: 'assistant', content: out.reply });
      const d = out.quest ? draftFrom(out.quest) : null;
      if (out.done && d?.title) offer(d);
      input.focus({ preventScroll: true });
    };

    function offer(d) {
      confirmBox.innerHTML = `<div class="card soft stack tight"><span class="eyebrow">your quest</span><h2 class="title">${esc(d.title)}</h2>
        <p class="muted">${[d.where && `at ${esc(d.where)}`, d.around && esc(d.around), when(d.at), d.hobby && `#${esc(d.hobby)}`, d.useLocation && 'check in with location'].filter(Boolean).join(' · ')}</p>
        <div class="row"><button class="btn dark" id="make">make this quest</button><button class="btn line" id="tweak">keep chatting</button></div></div>`;
      $('#tweak', confirmBox).onclick = () => { confirmBox.innerHTML = ''; input.focus(); };
      $('#make', confirmBox).onclick = () => {
        const { hobby, ...draft } = d;
        const q = newQuest(draft);
        if (hobby) { q.hobby = addHobby(hobby); save(); }
        go(`#quest/${q.id}`);
      };
    }
  }
}
