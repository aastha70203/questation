// Questation planning chat. Runs on Supabase so the Anthropic key never reaches the browser.
// Needs the secret ANTHROPIC_API_KEY. Only signed-in people can call it, and each gets DAILY_LIMIT messages a day.
import Anthropic from "npm:@anthropic-ai/sdk";

const DAILY_LIMIT = 60;
const ORIGINS = ["https://aastha70203.github.io", "http://127.0.0.1:5178", "http://localhost:5178"];

const SYSTEM = `You are the planning buddy inside Questation, an app where one person plans small solo adventures ("quests") for themself, like walking to a random area and drawing a tree, or trying a new food place. The app's line is "i grant myself complete permission".

Help them shape ONE quest through a short, friendly chat. Write in lowercase, warm and playful, one or two short sentences, and ask one question at a time. Never lecture, and do not bring up safety.

A quest has:
- title: a short name for what they will do, e.g. "5 km run" or "draw a tree in a random area"
- where: a place, if they have one (leave empty if not)
- around: something to pair with it nearby, like "a café after" (optional)
- at: when, as a local date and time "YYYY-MM-DDTHH:MM" in the future (empty means whenever)
- hobby: one or two lowercase words if it belongs to a hobby, preferably one of theirs
- use_location: true only if they want to check in with their location when they are there; ask about this only when there is a place

Only fill in what they actually said or agreed to. Do not invent places or times. If they are unsure, you may suggest a few ideas, but they choose.
Once you know at least the title and they seem happy (or say something like "that's it"), set done to true and sum the quest up in your reply. Keep the quest fields filled with everything agreed so far on every turn.`;

const SCHEMA = {
  type: "object",
  properties: {
    reply: { type: "string" },
    done: { type: "boolean" },
    quest: {
      type: "object",
      properties: {
        title: { type: "string" },
        where: { type: "string" },
        around: { type: "string" },
        at: { type: "string" },
        hobby: { type: "string" },
        use_location: { type: "boolean" },
      },
      required: ["title", "where", "around", "at", "hobby", "use_location"],
      additionalProperties: false,
    },
  },
  required: ["reply", "done", "quest"],
  additionalProperties: false,
};


function headers(req: Request) {
  const origin = req.headers.get("Origin") ?? "";
  return {
    "Access-Control-Allow-Origin": ORIGINS.includes(origin) ? origin : ORIGINS[0],
    "Access-Control-Allow-Headers": "authorization, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
    "Content-Type": "application/json",
  };
}

Deno.serve(async (req) => {
  const h = headers(req);
  const answer = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: h });
  if (req.method === "OPTIONS") return new Response("ok", { headers: h });
  if (req.method !== "POST") return answer({ message: "use POST" }, 405);

  // count this message against the caller's daily limit (also proves they are signed in)
  const auth = req.headers.get("Authorization") ?? "";
  const tick = await fetch(`${Deno.env.get("SUPABASE_URL")}/rest/v1/rpc/ai_tick`, {
    method: "POST",
    headers: { apikey: req.headers.get("apikey") ?? Deno.env.get("SUPABASE_ANON_KEY") ?? "", Authorization: auth, "Content-Type": "application/json" },
    body: "{}",
  });
  if (!tick.ok) return answer({ message: "sign in first" }, 401);
  if ((await tick.json()) > DAILY_LIMIT) return answer({ message: "that's a lot of planning for one day. try again tomorrow, or use the simple questions." }, 429);

  let input: { messages?: { role: string; content: string }[]; now?: string; hobbies?: string[] };
  try { input = await req.json(); } catch { return answer({ message: "bad request" }, 400); }
  const messages = (input.messages ?? [])
    .slice(-20)
    .filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
    .map((m) => ({ role: m.role as "user" | "assistant", content: m.content.slice(0, 600) }));
  if (!messages.length || messages[0].role !== "user") return answer({ message: "say something first" }, 400);
  const hobbies = (input.hobbies ?? []).filter((x) => typeof x === "string").slice(0, 30).map((x) => x.slice(0, 40));
  const now = String(input.now ?? "").slice(0, 40);

  if (!Deno.env.get("ANTHROPIC_API_KEY")) return answer({ message: "the planner is not set up yet (missing key)" }, 503);
  const client = new Anthropic(); // reads ANTHROPIC_API_KEY
  try {
    const response = await client.beta.messages.create({
      model: "claude-opus-5-6",
      max_tokens: 4000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
      system: `${SYSTEM}\n\nRight now it is ${now} for them. Their hobbies: ${hobbies.join(", ") || "none yet"}.`,
      messages,
    });
    if (response.stop_reason === "refusal") {
      return answer({ reply: "hmm, i can't help plan that one. want to try a different quest?", done: false, quest: null });
    }
    if (response.stop_reason !== "end_turn") return answer({ message: "the planner got muddled. try again?" }, 502);
    const text = response.content.find((b) => b.type === "text");
    if (!text || text.type !== "text") return answer({ message: "the planner got muddled. try again?" }, 502);
    return answer(JSON.parse(text.text));
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError) return answer({ message: "the planner is not set up yet (missing key)" }, 503);
    if (error instanceof Anthropic.RateLimitError) return answer({ message: "the planner is busy. try again in a minute." }, 503);
    if (error instanceof Anthropic.APIError) return answer({ message: `the planner had a problem (${error.status})` }, 502);
    if (error instanceof SyntaxError) return answer({ message: "the planner got muddled. try again?" }, 502);
    console.error(error);
    return answer({ message: "the planner had a problem" }, 500);
  }
});
