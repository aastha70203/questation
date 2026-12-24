import { data, save, addPhoto, removePhoto } from '../store.js';
import { parseICS } from '../logic.js';
import { accountCard } from './account.js';
import { calendarLink, readLink, forgetLink } from '../calendarlink.js';
import { $, head, hobbyPicker, photoSlot, loadPhotos, when } from '../ui.js';

export function profile(view, arg, go, redraw) {
  view.innerHTML = `<div class="stack">${head('#profile', '<i>you</i>')}<div class="cols">
    <section class="card"><div class="avatar">${data.avatar ? photoSlot(data.avatar) : '<span aria-hidden="true">✦</span>'}</div><button class="btn line" id="pick">change photo</button><input type="file" id="avatar" accept="image/*" hidden>
      <label>name<input id="name" placeholder="your name" maxlength="40"></label><label>about me and my hobbies<textarea id="about" placeholder="a line about you"></textarea></label></section>
    <section class="card"><h2>my hobbies</h2><div id="picker" class="stack"></div></section>
    <section class="card"><h2>google calendar</h2><p class="muted">so random ideas can land in your free time. only busy times are kept, in this browser: never event names.</p>
      <details class="muted"><summary>where do i find my secret address?</summary>open google calendar on a computer, go to settings, pick your calendar under "settings for my calendars", and copy "secret address in iCal format". keep it private: anyone with it can see your calendar.</details>
      <form class="inline" id="link-form"><input id="link" type="password" autocomplete="off" aria-label="secret address in iCal format" placeholder="paste your secret address"><button class="btn dark">${calendarLink() ? 'refresh' : 'connect'}</button></form>
      <p id="cal" role="status"></p>
      <button class="btn line push" id="import">or choose a calendar file</button><input type="file" id="ics" accept=".ics,text/calendar" hidden>
      ${data.calendar ? '<button class="btn line" id="forget">forget my calendar</button>' : ''}</section>
    <section class="card" id="account"></section>
    </div>
    <div class="row"><button class="btn" id="saveme">save changes</button><span role="status" id="saved" class="muted"></span></div></div>`;

  /* keep what is typed when the screen is redrawn for a photo or calendar */
  const keep = () => {
    data.name = $('#name', view).value.trim();
    data.about = $('#about', view).value.trim();
    data.hobbies = [...selected];
    return save();
  };
  $('#name', view).value = data.name;
  $('#about', view).value = data.about;
  const selected = new Set(data.hobbies);
  hobbyPicker($('#picker', view), selected, () => { $('#saved', view).textContent = 'not saved yet'; });
  $('#saveme', view).onclick = () => { if (keep()) $('#saved', view).textContent = 'saved ✦'; };

  if (data.calendar) $('#cal', view).textContent = `${data.calendar.source === 'link' ? 'updated from google' : 'calendar added'} ${when(data.calendar.importedAt)}: ${data.calendar.busy.length} busy times in the next 30 days.${data.calendar.source === 'link' ? ' it refreshes by itself every few hours.' : ''}`;
  $('#link', view).value = calendarLink();
  $('#link-form', view).onsubmit = async (e) => {
    e.preventDefault();
    const button = $('#link-form button', view);
    button.disabled = true;
    $('#cal', view).textContent = 'reading your calendar...';
    try {
      await readLink($('#link', view).value);
      keep();
      redraw();
    } catch (error) {
      $('#cal', view).textContent = error.message;
      button.disabled = false;
    }
  };
  $('#import', view).onclick = () => $('#ics', view).click();
  $('#ics', view).onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const text = await file.text();
    if (!text.includes('BEGIN:VCALENDAR')) { $('#cal', view).textContent = 'that does not look like a calendar (.ics) file.'; return; }
    forgetLink();
    data.calendar = { importedAt: Date.now(), busy: parseICS(text) };
    keep();
    redraw();
  };
  const forget = $('#forget', view);
  if (forget) forget.onclick = () => { forgetLink(); data.calendar = null; keep(); redraw(); };

  $('#pick', view).onclick = () => $('#avatar', view).click();
  $('#avatar', view).onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const old = data.avatar;
      data.avatar = await addPhoto(file);
      if (keep() && old) removePhoto(old);
      redraw();
    } catch { alert('Could not use that file. Is it a picture?'); }
  };
  accountCard(view, redraw);
  loadPhotos(view);
}
