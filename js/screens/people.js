import { data, save } from '../store.js';
import { session } from '../cloud.js';
import { ensureProfile, myProfile, people, followCode, answer, unlink } from '../social.js';
import { $, $$, esc, head } from '../ui.js';

const nameOf = (p) => esc(p.display_name || 'a quester');
const problem = (error) => (error.message || 'something went wrong').toLowerCase();

export function peoplePage(view, arg, go, redraw) {
  const s = session();
  if (!s) {
    view.innerHTML = `<div class="stack">${head('#friends', 'your <i>people</i>')}<section class="card"><h2>sign in first</h2><p class="muted">friends need an account, so we know whose quests are whose.</p><div><a class="btn" href="#profile">sign in on your profile</a></div></section></div>`;
    return;
  }
  const mode = data.followMode || 'approve';
  view.innerHTML = `<div class="stack">${head('#friends', 'your <i>people</i>', 'friends see every quest you finish, with its photos. never the place or the plan.')}
    <div class="cols">
      <section class="card"><h2>you</h2>
        <label>name shown to friends<input id="dname" maxlength="40" placeholder="a nickname is fine"></label>
        <fieldset class="stack tight"><legend class="eyebrow">who can follow you</legend>
          <label class="choice"><input type="radio" name="mode" value="approve" ${mode === 'approve' ? 'checked' : ''}> people i approve (you both see each other)</label>
          <label class="choice"><input type="radio" name="mode" value="open" ${mode === 'open' ? 'checked' : ''}> anyone with my code, no asking (they see your finished quests and photos)</label>
        </fieldset>
        <button class="btn light" id="save-me">save</button><p role="status" id="me-status" class="muted"></p>
        <p class="eyebrow">your code</p><p class="code" id="code">...</p><button class="btn line" id="copy">copy my code</button></section>
      <section class="card"><h2>add a friend</h2><p class="muted">ask them for their code.</p>
        <form class="inline" id="add"><input id="their-code" aria-label="their code" placeholder="ABCD-2345" maxlength="12" autocomplete="off"><button class="btn">add</button></form>
        <p role="status" id="add-status"></p></section>
      <section class="card" id="lists" aria-live="polite"><p class="muted">loading...</p></section>
    </div></div>`;
  $('#dname', view).value = data.displayName || '';
  const showCode = (p) => { $('#code', view).textContent = p ? `${p.code.slice(0, 4)}-${p.code.slice(4)}` : 'could not load'; };
  ensureProfile().then(showCode).catch((e) => { $('#code', view).textContent = problem(e); });

  $('#save-me', view).onclick = async () => {
    data.displayName = $('#dname', view).value.trim();
    data.followMode = $('input[name=mode]:checked', view).value;
    save();
    $('#me-status', view).textContent = 'saving...';
    try { showCode(await ensureProfile()); $('#me-status', view).textContent = 'saved ✦'; }
    catch (e) { $('#me-status', view).textContent = problem(e); }
  };
  $('#copy', view).onclick = async () => {
    const code = myProfile()?.code;
    if (!code) return;
    try { await navigator.clipboard.writeText(code); $('#copy', view).textContent = 'copied ✦'; }
    catch { $('#copy', view).textContent = 'copy it by hand'; }
  };
  $('#add', view).onsubmit = async (e) => {
    e.preventDefault();
    const out = $('#add-status', view);
    const code = $('#their-code', view).value.trim();
    if (!code) return;
    out.textContent = 'adding...';
    try {
      await ensureProfile();
      const result = await followCode(code);
      out.textContent = result === 'accepted' ? 'done. their finished quests now show on your home.' : 'request sent. once they accept, you will see each other.';
      $('#their-code', view).value = '';
      lists();
    } catch (error) { out.textContent = problem(error); }
  };

  async function lists() {
    const box = $('#lists', view);
    let all;
    try { all = await people(); } catch (e) { box.innerHTML = `<p>${esc(problem(e))}</p>`; return; }
    if (!box.isConnected) return;
    const me = s.id;
    const requests = all.filter((p) => p.direction === 'follower' && p.status === 'pending');
    const following = all.filter((p) => p.direction === 'following');
    const followers = all.filter((p) => p.direction === 'follower' && p.status === 'accepted');
    const row = (p, buttons) => `<li><span>${nameOf(p)}${p.status === 'pending' && p.direction === 'following' ? ' <span class="muted">· waiting</span>' : ''}</span><span class="row">${buttons}</span></li>`;
    box.innerHTML = `
      <h2>requests</h2><ul class="list">${requests.map((p) => row(p, `<button class="btn dark small" data-yes="${p.user_id}">accept</button><button class="btn line small" data-no="${p.user_id}">decline</button>`)).join('') || '<li class="muted">none right now</li>'}</ul>
      <h2>you follow</h2><ul class="list">${following.map((p) => row(p, `<button class="btn line small" data-unfollow="${p.user_id}">${p.status === 'pending' ? 'cancel' : 'remove'}</button>`)).join('') || '<li class="muted">no one yet</li>'}</ul>
      <h2>follow you</h2><ul class="list">${followers.map((p) => row(p, `<button class="btn line small" data-drop="${p.user_id}">remove</button>`)).join('') || '<li class="muted">no one yet</li>'}</ul>`;
    const act = async (button, work) => {
      button.disabled = true;
      try { await work(); } catch (e) { alert(problem(e)); }
      lists();
    };
    $$('[data-yes]', box).forEach((b) => { b.onclick = () => act(b, () => answer(b.dataset.yes, true)); });
    $$('[data-no]', box).forEach((b) => { b.onclick = () => act(b, () => answer(b.dataset.no, false)); });
    $$('[data-unfollow]', box).forEach((b) => { b.onclick = () => act(b, () => unlink(me, b.dataset.unfollow)); });
    $$('[data-drop]', box).forEach((b) => {
      b.onclick = () => { if (confirm('Remove them? They will stop seeing your finished quests.')) act(b, () => unlink(b.dataset.drop, me)); };
    });
  }
  lists();
}
