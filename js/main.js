import { data, save, migrate, onOutsideChange, onSave } from './store.js';
import { takeRedirect, sync } from './cloud.js';
import { signin } from './screens/account.js';
import { peoplePage } from './screens/people.js';
import { isMissed } from './logic.js';
import { $ } from './ui.js';
import { sparkle } from './cursor.js';
import { checkIn, locationAllowed } from './checkin.js';
import { welcome, hobbies, past } from './screens/onboarding.js';
import { home, explore } from './screens/home.js';
import { plan } from './screens/plan.js';
import { questPage, missed } from './screens/quest.js';
import { quests } from './screens/quests.js';
import { profile } from './screens/profile.js';

/* name: [screen, the way it arrives] */
const SCREENS = {
  welcome: [welcome, ''], hobbies: [hobbies, 'slide'], past: [past, 'slide'],
  home: [home, 'rise'], explore: [explore, 'zoom'], plan: [plan, 'bloom'],
  quests: [quests, 'unroll'], quest: [questPage, 'turn'], missed: [missed, 'tide'], profile: [profile, 'lifted'], signin: [signin, 'rise'], people: [peoplePage, 'zoom'],
};
const ONBOARDING = ['welcome', 'hobbies', 'past'];
const TABS = [['home', 'home'], ['explore', 'explore'], ['plan', '+ quest'], ['quests', 'quests'], ['profile', 'profile']];

function nav(page) {
  $('#nav').innerHTML = data.ready
    ? `<div class="topbar"><a class="logo" href="#home">queST<i>ation</i></a><nav class="tabs" aria-label="main">${TABS.map(([p, t]) => `<a href="#${p}" ${p === page ? 'aria-current="page"' : ''}>${t}</a>`).join('')}</nav></div>`
    : '';
}

const go = (hash) => { if (location.hash === hash) render(); else location.hash = hash; };
const redraw = () => render(false);
let signInProblem = '';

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
  if (!data.ready && !ONBOARDING.includes(page) && page !== 'signin') page = 'welcome';
  if (data.ready && (!Object.hasOwn(SCREENS, page) || ONBOARDING.includes(page))) page = 'home';
  nav(page);
  /* a fresh element each time, so an old screen's late work cannot touch the new one */
  const view = document.createElement('main');
  view.id = 'view';
  view.tabIndex = -1;
  const [screen, motion] = SCREENS[page];
  if (animate && motion) view.className = motion;
  $('#view').replaceWith(view);
  screen(view, arg, go, redraw, signInProblem);
}

/* a planned time has passed: ask kindly, once per visit */
const asked = new Set();
async function checkMissed() {
  if (!data.ready || /^#(plan|missed)/.test(location.hash) || document.activeElement?.matches('input, textarea')) return;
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

addEventListener('hashchange', () => { render(); scrollTo(0, 0); });
onOutsideChange(() => render(false));
render();
checkMissed();
setInterval(checkMissed, 30000);
sparkle();
await refresh();
if (data.ready && location.hash === '#signin' && !signInProblem) go('#profile');
addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
