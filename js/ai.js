/* The AI planning chat. The Anthropic key lives on the server (supabase/functions/plan). */
import { request, token, jsonBody, session } from './cloud.js';
import { data } from './store.js';
import { planner } from './services.js';

/* off until an Anthropic key is added on Supabase; then set planner.connected to true */
export const aiReady = () => planner.connected && Boolean(session()) && localStorage.getItem('questation-ai') !== 'off';
export const setAi = (on) => localStorage.setItem('questation-ai', on ? 'on' : 'off');

const pad = (n) => String(n).padStart(2, '0');
const localNow = () => {
  const d = new Date();
  return `${d.toLocaleDateString('en', { weekday: 'long' })} ${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

/* sends the chat so far; returns { reply, done, quest } */
export async function askPlanner(messages) {
  const response = await request('/functions/v1/plan', {
    token: await token(),
    wait: 90000,
    ...jsonBody({ messages, now: localNow(), hobbies: data.hobbies }),
  });
  return response.json();
}

/* turns the planner's quest into the app's draft; times must be in the future */
export function draftFrom(q) {
  const at = q.at ? new Date(q.at).getTime() : 0;
  return {
    title: String(q.title || '').trim().slice(0, 120),
    where: String(q.where || '').trim().slice(0, 120),
    around: String(q.around || '').trim().slice(0, 120),
    at: at > Date.now() ? at : 0,
    useLocation: Boolean(q.use_location && q.where),
    hobby: String(q.hobby || '').trim().toLowerCase().slice(0, 40),
  };
}
