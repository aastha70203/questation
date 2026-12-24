/* The front door: nothing else opens until you are signed in. Sign in and register both send an email link. */
import { sendLink } from '../cloud.js';
import { $, $$, esc } from '../ui.js';

const SENT = 'questation-link-sent';
let mode = 'register';
let curtainShown = false;

export function gate(view, arg, go, redraw, problem = '') {
  const sentTo = sessionStorage.getItem(SENT) || '';
  const isNew = mode === 'register';
  view.innerHTML = `<div class="cols tall">
    <section class="stack centre"><span class="eyebrow">#welcome</span><h1 class="hero">queST<i class="accent">ation</i></h1>
      <p class="muted">a few things about you, then your first quest.</p></section>
    <section class="card pink arch bottom gate">${sentTo
      ? `<h1><i>check your</i><br>email</h1><p>we sent a link to <b>${esc(sentTo)}</b>. open it in this same browser and you are in.</p>
         <p class="muted-dark">nothing there? look in spam, or give it a minute.</p>
         <button class="btn line" id="again">use a different email</button>`
      : `<div class="row switch" role="tablist" aria-label="sign in or register">
           <button class="btn ${isNew ? 'dark' : 'light'}" role="tab" aria-selected="${isNew}" data-mode="register">register</button>
           <button class="btn ${isNew ? 'light' : 'dark'}" role="tab" aria-selected="${!isNew}" data-mode="signin">sign in</button></div>
         <h1><i>${isNew ? 'i grant myself' : 'welcome'}</i><br>${isNew ? 'complete permission' : 'back'}</h1>
         <p>${isNew ? 'make your account with just your email. no password, ever.' : 'type your email and we will send you a link to get back in.'}</p>
         <form class="stack" id="door"><label>email<input type="email" id="email" required autocomplete="email" placeholder="you@example.com"></label>
           <button class="btn dark">${isNew ? 'create my account' : 'send me a link'}</button></form>`}
      <p role="alert" id="door-status">${esc(problem)}</p></section></div>`;

  if (!curtainShown) {
    curtainShown = true;
    view.insertAdjacentHTML('beforeend', '<div class="curtain" aria-hidden="true"></div>');
  }

  $$('[data-mode]', view).forEach((b) => { b.onclick = () => { mode = b.dataset.mode; redraw(); }; });
  const again = $('#again', view);
  if (again) { again.onclick = () => { sessionStorage.removeItem(SENT); redraw(); }; return; }

  $('#door', view).onsubmit = async (e) => {
    e.preventDefault();
    const button = $('#door button', view);
    const out = $('#door-status', view);
    const email = $('#email', view).value.trim();
    button.disabled = true;
    out.textContent = 'sending...';
    try {
      await sendLink(email);
      sessionStorage.setItem(SENT, email);
      redraw();
    } catch (error) {
      out.textContent = `could not send it: ${error.message}`;
      button.disabled = false;
    }
  };
}

export const clearSent = () => sessionStorage.removeItem(SENT);

/* the moment of getting in: a short curtain, then the site */
export function enter(view, text = 'opening your quests...') {
  view.innerHTML = `<div class="cols tall"><section class="stack centre"><span class="eyebrow">#questation</span><h1 class="hero">queST<i class="accent">ation</i></h1><p class="muted" role="status">${esc(text)}</p></section></div>`;
}
