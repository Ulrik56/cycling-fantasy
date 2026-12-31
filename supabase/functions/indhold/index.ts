// Henter kommende løb med danskere (cykelkalenderen.dk) og nyeste podcastafsnit til fanen Overblik.
// Kaldes kun fra databasen (private.call_indhold). Siger en side nej, stopper vi og beholder de gamle data.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import { calendar, cancelled, country, danes, Dane, episode } from "./parse.ts";

const SITE = "https://cykelkalenderen.dk";
const DAYS_AHEAD = 10; // startlister hentes kun for løb inden for så mange dage
const PODCASTS = [
  { name: "Forhjulslir", feed: "https://forhjulslir.libsyn.com/rss", url: "https://open.spotify.com/show/5ottGxVEYNAjTEr3DPJsuo" },
  { name: "Lang Distance", feed: "https://anchor.fm/s/101ccdf38/podcast/rss", url: "https://open.spotify.com/show/6ZDNHkX4HQmsykPWKAHeSV" },
];

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
async function rpc(name: string, args: Record<string, unknown> = {}) {
  const { data, error } = await db.rpc(name, args);
  if (error) throw new Error(`${name}: ${error.message}`);
  return data;
}

async function open(url: string) {
  const r = await fetch(url, { headers: { "User-Agent": "Cykelmanager/0.1 (+https://cykelmanager.dk)" }, signal: AbortSignal.timeout(30_000) });
  if (!r.ok) { await r.body?.cancel(); throw new Error(`${url}: HTTP ${r.status}`); }
  return r;
}
async function page(path: string) {
  await new Promise((r) => setTimeout(r, 1000));
  return (await open(SITE + path)).text();
}
// Feedene er store. Vi læser kun til og med det første afsnit.
async function firstItem(url: string) {
  const reader = (await open(url)).body!.pipeThrough(new TextDecoderStream()).getReader();
  let xml = "";
  while (!xml.includes("</item>") && xml.length < 3_000_000) {
    const { value, done } = await reader.read();
    if (done) break;
    xml += value;
  }
  await reader.cancel();
  return xml;
}

// Løb og land: UCI's kommende kalender, vores egne løb og det, vi fandt sidst. Mangler UCI, klarer vi os med resten.
async function countries(): Promise<[string, string][]> {
  const known: [string, string][] = await rpc("race_countries");
  try {
    const { items } = await (await open("https://www.uci.org/api/calendar/upcoming?discipline=ROA")).json();
    for (const month of items) for (const day of month.items) for (const r of day.items) if (r.name && r.country) known.push([r.name, r.country]);
  } catch (e) { console.warn(`UCI's kalender: ${e}`); }
  return known;
}

async function races(months?: string[]) {
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Copenhagen" });
  const [y, m] = today.split("-").map(Number);
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
  const days = [];
  for (const month of months ?? [today.slice(0, 7), next]) days.push(...calendar(await page(`/loebskalender?vis=liste&m=${month}`)));
  if (!days.length) throw new Error("Fandt ingen løb. Har cykelkalenderen.dk ændret opbygning?");

  const from = months ? days[0].day : today;
  const limit = new Date(Date.parse(from) + DAYS_AHEAD * 86400_000).toISOString().slice(0, 10);
  const known = await rpc("danish_cyclists");
  const lands = await countries();
  const list = [];
  for (const race of new Set(days.map((d) => d.race))) {
    const own = days.filter((d) => d.race === race).sort((a, b) => a.day.localeCompare(b.day));
    const last = own[own.length - 1];
    if (last.day < from || cancelled(own[0].name, own[0].day)) continue;
    const near = own.find((d) => d.day >= from)!;
    const count = Math.max(...own.map((d) => d.danes));
    let names: Dane[] = [];
    if (count && near.day <= limit) {
      names = danes(await page(`${near.path}?view=deltagere`), known);
      if (names.length < count) {
        const more = danes(await page(near.path), known);
        if (more.length > names.length) names = more;
      }
    }
    list.push({ name: own[0].name, country: country(own[0].name, lands), url: SITE + near.path, from: own[0].day, to: last.day, count: Math.max(count, names.length), danes: names,
      days: own.map((d) => ({ day: d.day, stage: d.stage, tv: d.tv })) });
  }
  return list.sort((a, b) => a.from.localeCompare(b.from));
}

async function podcasts() {
  const out = [];
  for (const p of PODCASTS) out.push({ name: p.name, url: p.url, ...episode(await firstItem(p.feed)) });
  return out;
}

// Skriver til alarmen (private.runs), om hentningen lykkedes. Må aldrig selv vælte noget.
const log = (job: string, error: string | null) => rpc("log_run", { p_job: job, p_error: error }).catch((e) => console.warn(e));

Deno.serve(async (req) => {
  let action = "";
  try {
    const key = req.headers.get("x-import-key") ?? "";
    if (!key || !(await rpc("import_check", { p_key: key }))) return new Response("Nej", { status: 401 });
    const b = await req.json();
    if (!b.dry) action = String(b.action);
    const data = b.action === "loeb" ? await races(b.months) : b.action === "podcasts" ? await podcasts() : null;
    if (!data) return Response.json({ error: "Ukendt handling" }, { status: 400 });
    if (b.dry) return Response.json(data);
    await rpc("import_content", { p_key: b.action, p_data: data });
    await log(action, null);
    return Response.json({ saved: data.length });
  } catch (e) {
    if (action) await log(action, String((e as Error).message ?? e));
    return Response.json({ error: String((e as Error).message ?? e) }, { status: 500 });
  }
});
