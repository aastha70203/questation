import { session, sendLink, signOut, sync, status, onStatus } from '../cloud.js';
import { data } from '../store.js';
import { $, esc, head } from '../ui.js';

export function accountCard(view, redraw, message = '') {
  const box = $('#account', view);
  const s = session();
  box.innerHTML = s
    ? `<h2>your account</h2><p class="muted">signed in as ${esc(s.email)}. quests and photos sync privately; only you can read them.</p>
       <p role="status" id="sync-status">${esc(status)}</p><button class="btn light" id="sync-now">sync now</button><a class="btn light" href="#people">friends</a><button class="btn line" id="sign-out">sign out</button>
       <p class="muted">signing out keeps a copy in this browser.</p>`
    : `<h2>sign in to sync</h2><p class="muted">optional. we email you a link; no password. open it in this same browser.</p>
       <form class="stack"><label>email<input type="email" id="email" required autocomplete="email"></label><button class="btn">email me a link</button></form>
       <p role="status" id="sync-status">${esc(message)}</p>`;
  const out = $('#sync-status', box);
  if (!out) return;
  onStatus((text) => { if (out.isConnected) out.textContent = text; });
  if (s) {
    $('#sync-now', box).onclick = async () => { if (await sync()) redraw(); };
    $('#sign-out', box).onclick = async () => { await signOut(); redraw(); };
    return;
  }
  $('form', box).onsubmit = async (e) => {
    e.preventDefault();
    const button = $('button', box);
    button.disabled = true;
    out.textContent = 'sending...';
    try { await sendLink($('#email', box).value.trim()); out.textContent = 'check your email for the link.'; }
    catch (error) { out.textContent = `could not send it: ${error.message}`; button.disabled = false; }
  };
}

export function signin(view, arg, go, redraw, message) {
  view.innerHTML = `<div class="cols">${head('#account', 'your quests, <i>wherever you are</i>')}<section class="card" id="account"></section></div>
    <div class="row"><a class="btn dark" href="#${data.ready ? 'home' : 'welcome'}">back</a></div>`;
  accountCard(view, redraw, message);
}
