import { data, save } from '../store.js';
import { $, $$, head, hobbyPicker } from '../ui.js';

let curtainShown = false;

export function welcome(view) {
  view.innerHTML = `<div class="cols tall">
    <section class="stack centre"><span class="eyebrow">#welcome</span><h1 class="hero">queST<i class="accent">ation</i></h1>
      <p class="muted">a few things about you, then your first quest.</p><div class="row"><a class="btn" href="#hobbies">let us begin</a><a class="btn line" href="#signin">i have an account</a></div></section>
    <section class="card pink bottom"><h1><i>i grant myself</i><br>complete permission</h1></section></div>`;
  if (!curtainShown) {
    curtainShown = true;
    view.insertAdjacentHTML('beforeend', '<div class="curtain" aria-hidden="true"></div>');
  }
}

export function hobbies(view, arg, go) {
  view.innerHTML = `<div class="cols">${head('#questation · 1 of 2', 'what do you <i>love</i> doing?', 'pick all that feel like you')}
    <section class="card"><div id="picker" class="stack"></div><label>tell me more about them<textarea id="about" placeholder="since when, how often, anything..."></textarea></label><button class="btn" id="next">next</button></section></div>`;
  const selected = new Set(data.hobbies);
  hobbyPicker($('#picker', view), selected);
  $('#about', view).value = data.about;
  $('#next', view).onclick = () => {
    data.hobbies = [...selected];
    data.about = $('#about', view).value.trim();
    save();
    go('#past');
  };
}

export function past(view, arg, go) {
  view.innerHTML = `<div class="cols">${head('#questation · 2 of 2', 'any quests you have <i>already done?</i>', 'totally optional')}
    <section class="card"><label>a past quest<textarea class="past" placeholder="for example: painted something i was proud of"></textarea></label><label>another one<textarea class="past" placeholder="another one, if you like"></textarea></label>
    <div class="row"><button class="btn" id="enter">save and enter</button><button class="btn dark" id="skip">skip for now</button></div></section></div>`;
  const finish = (keep) => {
    if (keep) data.past = $$('.past', view).map((t) => t.value.trim()).filter(Boolean);
    data.ready = true;
    save();
    go('#home');
  };
  $('#enter', view).onclick = () => finish(true);
  $('#skip', view).onclick = () => finish(false);
}
