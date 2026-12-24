/* "were you there?" The position is compared on this device and never stored or sent. */
import { save } from './store.js';
import { nearSpot } from './logic.js';
import { findSpots } from './places.js';

const position = () => new Promise((resolve, reject) => {
  if (!navigator.geolocation) { reject(new Error('no location')); return; }
  navigator.geolocation.getCurrentPosition(
    (p) => resolve({ lat: p.coords.latitude, lon: p.coords.longitude, accuracy: p.coords.accuracy }),
    reject,
    { timeout: 15000, maximumAge: 60000 },
  );
});

export async function locationAllowed() {
  try { return (await navigator.permissions.query({ name: 'geolocation' })).state === 'granted'; }
  catch { return false; }
}

/* returns { state: 'there' | 'far' | 'unknown', km, name }; throws if no location is shared */
export async function checkIn(q) {
  const here = await position();
  if (q.where && !q.spots?.length) {
    try { q.spots = await findSpots(q.where); save(); } catch { /* offline or busy: treated as unknown */ }
  }
  const match = q.spots?.length ? nearSpot(here, q.spots) : null;
  if (match && !match.near) return { state: 'far', km: match.km, name: match.spot.name };
  q.checkedInAt = Date.now();
  q.verified = Boolean(match);
  save();
  return { state: match ? 'there' : 'unknown' };
}
