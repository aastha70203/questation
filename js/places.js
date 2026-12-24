/* Real places from OpenStreetMap: free, no key. Only a quest's place is ever sent, never where you are. */

async function json(url, options) {
  const response = await fetch(url, { ...options, signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw new Error(`places service answered ${response.status}`);
  return response.json();
}

/* every match for a typed place name */
export async function findSpots(name) {
  const found = await json(`https://nominatim.openstreetmap.org/search?${new URLSearchParams({ format: 'jsonv2', limit: '5', q: name })}`);
  return found.map((p) => ({
    name: p.display_name.split(',').slice(0, 3).join(','),
    lat: Number(p.lat),
    lon: Number(p.lon),
    box: p.boundingbox.map(Number), // south, north, west, east
  }));
}

/* named cafés and parks within about 800 metres */
export async function nearby({ lat, lon }) {
  const around = `(around:800,${lat},${lon})`;
  const query = `[out:json][timeout:15];(nwr${around}[amenity~"^(cafe|ice_cream)$"][name];nwr${around}[leisure~"^(park|garden)$"][name];);out tags 30;`;
  const found = await json('https://overpass-api.de/api/interpreter', { method: 'POST', body: new URLSearchParams({ data: query }) });
  const seen = new Set();
  return found.elements
    .map((e) => ({ name: e.tags.name, kind: e.tags.amenity ? e.tags.amenity.replace('_', ' ') : e.tags.leisure }))
    .filter((p) => !seen.has(p.name) && seen.add(p.name))
    .slice(0, 8);
}
