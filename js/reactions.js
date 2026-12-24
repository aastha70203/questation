/* Likes and comments on shared quests. Who may see, like or comment is decided by the database (supabase/reactions.sql). */
import { request, token, jsonBody, session } from './cloud.js';
import { $, $$, esc, ago } from './ui.js';

const key = (user, id) => `${user}/${id}`;
const pairs = (posts) => `or=(${posts.map((p) => `and(post_user.eq.${p.user_id},post_id.eq."${encodeURIComponent(p.id)}")`).join(',')})`;
const get = async (path) => (await request(path, { token: await token() })).json();

/* everything for the posts on screen, in two requests */
export async function loadReactions(posts) {
  const likes = new Map();
  const comments = new Map();
  if (!posts.length) return { likes, comments };
  const [l, c] = await Promise.all([
    get(`/rest/v1/post_likes?select=post_user,post_id,user_id&${pairs(posts)}&limit=2000`),
    get(`/rest/v1/post_comments?select=id,post_user,post_id,user_id,author_name,body,created_at&${pairs(posts)}&order=created_at.asc&limit=1000`),
  ]);
  for (const r of l) { const k = key(r.post_user, r.post_id); likes.set(k, [...(likes.get(k) || []), r.user_id]); }
  for (const r of c) { const k = key(r.post_user, r.post_id); comments.set(k, [...(comments.get(k) || []), r]); }
  return { likes, comments };
}

export const like = async (user, id) => request('/rest/v1/post_likes', { token: await token(), ...jsonBody({ post_user: user, post_id: id }, { Prefer: 'return=minimal' }) });
export const unlike = async (user, id) => request(`/rest/v1/post_likes?post_user=eq.${user}&post_id=eq."${encodeURIComponent(id)}"&user_id=eq.${session().id}`, { token: await token(), method: 'DELETE' });
export async function addComment(user, id, body) {
  const response = await request('/rest/v1/post_comments', { token: await token(), ...jsonBody({ post_user: user, post_id: id, body }, { Prefer: 'return=representation' }) });
  return (await response.json())[0];
}
export const removeComment = async (commentId) => request(`/rest/v1/post_comments?id=eq.${commentId}`, { token: await token(), method: 'DELETE' });

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

function commentLine(c, me, postUser) {
  const mine = c.user_id === me;
  const name = mine ? 'you' : c.author_name || 'a quester';
  return `<li data-comment="${esc(c.id)}"><p><b>${esc(name)}</b> ${esc(c.body)}</p><span class="when">${ago(new Date(c.created_at).getTime())}${mine || postUser === me
    ? ` · <button class="link" data-uncomment="${esc(c.id)}" aria-label="delete ${mine ? 'your' : 'this'} comment">delete</button>` : ''}</span></li>`;
}

/* fills in the like and comment bar under every post in the box */
export async function drawReactions(box, posts) {
  const me = session()?.id;
  let state;
  try { state = await loadReactions(posts); } catch { $$('.react', box).forEach((r) => { r.hidden = true; }); return; }
  if (!box.isConnected) return;

  for (const post of $$('.post[data-post]', box)) {
    const [user, id] = [post.dataset.user, post.dataset.post];
    const k = key(user, id);
    const likes = new Set(state.likes.get(k) || []);
    const list = state.comments.get(k) || [];
    const bar = $('.react', post);
    const heart = $('[data-like]', bar);
    const talk = $('[data-talk]', bar);
    const panel = $('.comments', post);
    const ul = $('ul', panel);

    const showLikes = () => {
      const on = likes.has(me);
      heart.setAttribute('aria-pressed', String(on));
      heart.setAttribute('aria-label', on ? 'unlike' : 'like');
      $('.n', heart).textContent = likes.size || '';
      $('.liked', post).textContent = likes.size ? (on ? (likes.size === 1 ? 'you liked this' : `liked by you and ${plural(likes.size - 1, 'other')}`) : `${plural(likes.size, 'like')}`) : '';
    };
    const showComments = () => {
      $('.n', talk).textContent = list.length || '';
      ul.innerHTML = list.map((c) => commentLine(c, me, user)).join('');
      $('.none', panel).hidden = list.length > 0;
      $$('[data-uncomment]', ul).forEach((b) => {
        b.onclick = async () => {
          b.disabled = true;
          try {
            await removeComment(b.dataset.uncomment);
            list.splice(list.findIndex((c) => c.id === b.dataset.uncomment), 1);
            showComments();
          } catch { b.disabled = false; $('.oops', panel).textContent = 'could not delete it. try again.'; }
        };
      });
    };
    showLikes();
    showComments();
    bar.hidden = false;

    heart.onclick = async () => {
      const was = likes.has(me);
      if (was) likes.delete(me); else likes.add(me);
      heart.classList.toggle('pop', !was);
      showLikes();
      try { await (was ? unlike(user, id) : like(user, id)); }
      catch { if (was) likes.add(me); else likes.delete(me); showLikes(); }
    };
    $('.photo-area', post)?.addEventListener('dblclick', () => { if (!likes.has(me)) heart.click(); });
    talk.onclick = () => {
      panel.hidden = !panel.hidden;
      talk.setAttribute('aria-expanded', String(!panel.hidden));
      if (!panel.hidden) $('input', panel).focus();
    };
    $('form', panel).onsubmit = async (e) => {
      e.preventDefault();
      const input = $('input', panel);
      const body = input.value.trim();
      if (!body) return;
      const button = $('form button', panel);
      button.disabled = true;
      $('.oops', panel).textContent = '';
      try {
        list.push(await addComment(user, id, body));
        input.value = '';
        showComments();
      } catch (error) { $('.oops', panel).textContent = `could not post it: ${error.message}`; }
      button.disabled = false;
    };
  }
}
