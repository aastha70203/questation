// Questation calendar link: fetches a Google Calendar private address and sends back only the timing lines
// (start, end, repeats), never titles, places, notes or guests. Nothing is stored.
// Browsers cannot read calendar.google.com directly, which is why this runs on Supabase.
const ORIGINS = ["https://aastha70203.github.io", "http://127.0.0.1:5178", "http://localhost:5178"];
const GOOGLE_ICS = /^https:\/\/calendar\.google\.com\/calendar\/ical\/[^/?#\s]+\/(private-[0-9a-f]+|public)\/basic\.ics$/;
const KEEP = /^(DTSTART|DTEND|DURATION|RRULE|EXDATE|TRANSP|STATUS)[;:]/;
const LIMIT = 15 * 1024 * 1024;

function headers(req: Request) {
  const origin = req.headers.get("Origin") ?? "";
  return {
    "Access-Control-Allow-Origin": ORIGINS.includes(origin) ? origin : ORIGINS[0],
    "Access-Control-Allow-Headers": "authorization, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

/* keeps only timing lines inside events; drops time zone blocks, alarms and every text field */
function timesOnly(ics: string) {
  const out = ["BEGIN:VCALENDAR"];
  let inEvent = false;
  let nested = 0;
  for (const line of ics.replace(/\r?\n[ \t]/g, "").split(/\r?\n/)) {
    if (line === "BEGIN:VEVENT") { inEvent = true; nested = 0; out.push(line); continue; }
    if (!inEvent) continue;
    if (line === "END:VEVENT") { inEvent = false; out.push(line); continue; }
    if (line.startsWith("BEGIN:")) { nested += 1; continue; }
    if (line.startsWith("END:")) { nested -= 1; continue; }
    if (nested === 0 && KEEP.test(line)) out.push(line);
  }
  out.push("END:VCALENDAR");
  return out.join("\r\n");
}

Deno.serve(async (req) => {
  const h = headers(req);
  const fail = (message: string, status: number) => new Response(JSON.stringify({ message }), { status, headers: { ...h, "Content-Type": "application/json" } });
  if (req.method === "OPTIONS") return new Response("ok", { headers: h });
  if (req.method !== "POST") return fail("use POST", 405);

  let url = "";
  try { url = String((await req.json()).url ?? "").trim(); } catch { return fail("bad request", 400); }
  if (!GOOGLE_ICS.test(url)) return fail("that does not look like a google calendar secret address", 400);

  let response: Response;
  try {
    response = await fetch(url, { signal: AbortSignal.timeout(20000), redirect: "error" });
  } catch {
    return fail("could not reach google calendar", 502);
  }
  if (response.status === 404 || response.status === 403) return fail("google did not recognise that address. it may have been reset", 404);
  if (!response.ok) return fail(`google calendar did not answer (${response.status})`, 502);
  if (Number(response.headers.get("content-length") ?? 0) > LIMIT) return fail("that calendar is too big", 413);
  const text = await response.text();
  if (text.length > LIMIT) return fail("that calendar is too big", 413);
  if (!text.includes("BEGIN:VCALENDAR")) return fail("that address did not give a calendar", 502);
  return new Response(timesOnly(text), { headers: { ...h, "Content-Type": "text/calendar; charset=utf-8", "Cache-Control": "no-store" } });
});
