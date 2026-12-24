import { data, save, migrate, onOutsideChange, onSave } from './store.js';
import { takeRedirect, sync, session } from './cloud.js';
import { gate, enter, clearSent } from './screens/gate.js';
import { signin } from './screens/account.js';
import { peoplePage } from './screens/people.js';
import { isMissed } from './logic.js';
import { $ } from './ui.js';
import { sparkle } from './cursor.js';
import { checkIn, locationAllowed } from './checkin.js';
import { hobbies, past } from './screens/onboarding.js';
import { home, explore } from './screens/home.js';
import { plan } from './screens/plan.js';
import { questPage, missed } from './screens/quest.js';
import { quests } from './screens/quests.js';
import { profile } from './screens/profile.js';

/* name: [screen, the way it arrives] */
const SCREENS = {
  welcome: [gate, ''], hobbies: [hobbies, 'slide'], past: [past, 'slide'],
  home: [home, 'rise'], explore: [explore, 'zoom'], plan: [plan, 'bloom'],
  quests: [quests, 'unroll'], quest: [questPage, 'turn'], missed: [missed, 'tide'], profile: [profile, 'lifted'], signin: [signin, 'rise'], people: [peoplePage, 'zoom'],
};
const ONBOARDING = ['welcome', 'hobbies', 'past'];
const TABS = [['home', 'home'], ['explore', 'explore'], ['plan', '+ quest'], ['quests', 'quests'], ['profile', 'profile']];

function nav(page) {
  $('#nav').innerHTML = data.ready && session()
    ? `<div class="topbar"><a class="logo" href="#home">queST<i>ation</i></a><nav class="tabs" aria-label="main">${TABS.map(([p, t]) => `<a href="#${p}" ${p === page ? 'aria-current="page"' : ''}>${t}</a>`).join('')}</nav></div>`
    : '';
}

const go = (hash) => { if (location.hash === hash) render(); else location.hash = hash; };
const redraw = () => render(false);
let signInProblem = '';
let curtainNext = false;

/* sync, then show what arrived unless that would wipe something being typed */
async function refresh() {
  const changed = await sync();
  const busy = /^#(plan|missed|hobbies|past)/.test(location.hash)
    || document.activeElement?.matches('input, textarea')
    || $('#saved')?.textContent === 'not saved yet';
  if (changed && !busy) render(false);
}
let soon;
onSave(() => { clearTimeout(soon); soon = setTimeout(refresh, 2000); });

function render(animate = true) {
  let [page, arg] = location.hash.slice(1).split('/');
  /* signed out: only the front door. signed in: about you first, then everything */
  if (!session()) page = 'welcome';
  else if (!data.ready) { if (page !== 'past') page = 'hobbies'; }
  else if (!Object.hasOwn(SCREENS, page) || ONBOARDING.includes(page) || page === 'signin') page = 'home';
  nav(page);
  /* a fresh element each time, so an old screen's late work cannot touch the new one */
  const view = document.createElement('main');
  view.id = 'view';
  view.tabIndex = -1;
  const [screen, motion] = SCREENS[page];
  if (animate && motion) view.className = motion;
  $('#view').replaceWith(view);
  screen(view, arg, go, redraw, signInProblem);
  if (curtainNext) { curtainNext = false; view.insertAdjacentHTML('beforeend', '<div class="curtain" aria-hidden="true"></div>'); }
}

/* a planned time has passed: ask kindly, once per visit */
const asked = new Set();
async function checkMissed() {
  if (!data.ready || !session() || /^#(plan|missed)/.test(location.hash) || document.activeElement?.matches('input, textarea')) return;
  const q = data.quests.find((x) => isMissed(x) && !asked.has(`${x.id}:${x.at}`));
  if (!q) return;
  asked.add(`${q.id}:${q.at}`);
  /* "did you do it?" if location was already allowed and this quest uses it */
  if (q.useLocation && q.where && !q.checkedInAt && await locationAllowed()) await checkIn(q).catch(() => {});
  go(`#missed/${q.id}`);
}

/* first version stored fewer fields per quest */
for (const q of data.quests) Object.assign(q, { useLocation: q.useLocation || false, checkedInAt: q.checkedInAt || 0, photos: q.photos || [] });
if (data.quests.length) save();
await migrate();

signInProblem = await takeRedirect();
const justIn = Boolean(session()) && location.hash === '#signin' && !signInProblem;

addEventListener('hashchange', () => { render(); scrollTo(0, 0); signInProblem = ''; });
onOutsideChange(() => render(false));
/* signed in or out in another tab: follow along here */
addEventListener('storage', (e) => {
  if (e.key !== 'questation-session' && e.key !== null) return;
  clearSent();
  if (session()) curtainNext = true;
  render(false);
});
sparkle();
if (justIn) {
  /* bring the journal down first, so someone with an account lands on their own quests */
  clearSent();
  enter($('#view'));
  await Promise.race([sync(), new Promise((r) => { setTimeout(r, 8000); })]);
  curtainNext = true;
  history.replaceState(null, '', `${location.pathname}#${data.ready ? 'home' : 'hobbies'}`);
  render(false);
} else {
  render();
}
checkMissed();
setInterval(checkMissed, 30000);
await refresh();
addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
