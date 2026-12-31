// Henter ryttere, løb og resultater fra UCI DataRide til databasen.
// Kaldes kun fra databasen (private.call_uci_import), som sender en hemmelig nøgle med.
// Ingen omgåelse af spærringer: siger UCI nej, stopper importen, og fejlen gemmes i køen.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const BASE = "https://dataride.uci.ch/iframe";
const ROAD = 10;
const MEN_ELITE = 22;
const PAUSE_MS = 250;
const BUDGET_MS = 100_000;

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false } });

type Row = Record<string, any>;

async function rpc(name: string, args: Row = {}) {
  const { data, error } = await db.rpc(name, args);
  if (error) throw new Error(`${name}: ${error.message}`);
  return data;
}

async function post(path: string, data: Row): Promise<any> {
  await new Promise((r) => setTimeout(r, PAUSE_MS));
  const r = await fetch(`${BASE}/${path}/`, {
    method: "POST",
    headers: {
      "User-Agent": "Cykelmanager/0.1 (+https://cykelmanager.dk)",
      "X-Requested-With": "XMLHttpRequest",
    },
    body: new URLSearchParams(Object.entries(data).map(([k, v]) => [k, String(v)])),
    signal: AbortSignal.timeout(30_000),
  });
  const text = await r.text();
  if (!r.ok) throw new Error(`${path}: HTTP ${r.status} (cf-mitigated=${r.headers.get("cf-mitigated")})`);
  try { return JSON.parse(text); } catch { throw new Error(`${path}: ikke JSON (${text.length} tegn)`); }
}

async function paged(path: string, data: Row, size: number): Promise<Row[]> {
  const out: Row[] = [];
  for (let page = 1; page <= 200; page++) {
    const p = await post(path, { ...data, take: size, skip: (page - 1) * size, page, pageSize: size });
    const batch: Row[] = Array.isArray(p) ? p : p.data ?? [];
    out.push(...batch);
    const total = Array.isArray(p) ? out.length : p.total ?? out.length;
    if (out.length >= total) return out;
    if (!batch.length) throw new Error(`${path}: fik ${out.length} af ${total}`);
  }
  throw new Error(`${path}: for mange sider`);
}

const filters = (f: Row) => Object.fromEntries(Object.entries(f).flatMap(([k, v], i) =>
  [[`filter[filters][${i}][field]`, k], [`filter[filters][${i}][value]`, v]]));

// "/Date(850172400000)/" er midnat i Schweiz. 12 timer oveni giver den rigtige dato i UTC.
const day = (v: unknown) => {
  const m = /Date\((-?\d+)/.exec(String(v ?? ""));
  return m ? new Date(Number(m[1]) + 12 * 3600_000).toISOString().slice(0, 10) : null;
};
const clean = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim() || null;

async function ranking(b: Row) {
  const list = await paged("ObjectRankings", {
    rankingId: 1, disciplineId: ROAD, rankingTypeId: 1,
    ...filters({ RaceTypeId: 0, CategoryId: MEN_ELITE, SeasonId: b.season, MomentId: b.moment }),
  }, 1000);
  // Ældre ranglister kan have den samme rytter to gange.
  const once = [...new Map(list.filter((r) => r.UciId).map((r) => [r.UciId, r])).values()];
  const rows = once.map((r) => ({
    uci_id: r.UciId, name: clean(r.DisplayName), birth_date: day(r.BirthDate), nation: clean(r.NationName),
    team_code: clean(r.TeamCode), team_name: clean(r.TeamName), points: r.Points,
    sanctions: r.SanctionPoints ?? 0,
  }));
  // moment 0 = den nyeste. UCI fortæller selv, hvilken det er.
  const moment = once[0].MomentId;
  const date = day(once[0].ComputationDate);
  const saved = await rpc("import_ranking", { p_moment: moment, p_newest: !!b.newest, p_rows: rows });
  const sanctions = await rpc("import_sanctions", { p_moment: moment, p_date: date, p_rows: rows });
  return { moment, date, found: list.length, saved, sanctions };
}

// Ryttere, UCI har givet to ID'er: ID i trupperne -> ID på ranglisten.
const SAME: Record<string, string> = {
  "10089616260": "10148427966", // RAMIREZ Mateo
  "10147157165": "10009637033", // HONORÉ Mikkel
  "10149059678": "10106808401", // FLOREZ GARCES Samuel
};

// Officielle trupper. Kun herrernes WorldTeams (WTT) og ProTeams (PRT).
async function squads(b: Row) {
  const r = await fetch(`https://uci-teams.tech.uci.ch/api/team-directory/seasons/${Number(b.year)}`, {
    headers: { "User-Agent": "Cykelmanager/0.1 (+https://cykelmanager.dk)" },
    signal: AbortSignal.timeout(30_000),
  });
  if (!r.ok) throw new Error(`Trupper: HTTP ${r.status}`);
  const data = await r.json();
  const rows = data.riders.filter((x: Row) => x.disciplineId === ROAD && ["WTT", "PRT"].includes(x.teamType))
    .map((x: Row) => ({
      uci_id: SAME[x.uciId] ?? x.uciId, name: clean(`${x.lastName} ${x.firstName}`), birth_date: x.dateOfBirth,
      nation: x.nationality, team_code: x.teamCode, team_name: clean(x.teamName), team_type: x.teamType, neo: !!x.neo,
    }));
  if (rows.length < 500) throw new Error(`Trupper: kun ${rows.length} ryttere`);
  const ids = new Set(rows.map((x: Row) => x.uci_id));
  if (ids.size !== rows.length) throw new Error("Trupper: samme rytter på to hold");
  return { found: rows.length, saved: await rpc("import_squads", { p_season: Number(b.year), p_rows: rows }) };
}

async function calendar(b: Row) {
  const list = await paged("Competitions", {
    disciplineId: ROAD, "sort[0][field]": "StartDate", "sort[0][dir]": "desc",
    ...filters({ RaceTypeId: 0, CategoryId: 0, SeasonId: b.season }),
  }, 40);
  const rows = list.filter((r) => r.ClassCode !== "1.WWT" && r.ClassCode !== "2.WWT").map((r) => ({
    id: r.CompetitionId, uci_season: b.season, name: clean(r.CompetitionName), class: clean(r.ClassCode),
    country: clean(r.CountryIsoCode3), start_date: day(r.StartDate), end_date: day(r.EndDate),
  }));
  return { found: list.length, queued: await rpc("import_calendar", { p_rows: rows }) };
}

// Kvinder og juniorer giver ikke point på herrernes rangliste.
const isMen = (r: Row) => /^(men (elite|under)|mixed elite)/i.test(String(r.CategoryCode ?? "").trim());
// Trøjestillingen undervejs giver ingen UCI-point og springes over.
const skip = (name: string) => /^(stage|overall) (points|mountain|youth|sprint|team)|youth|team classification/i.test(name);

async function race(id: number, dry = false) {
  const races = await paged("Races", { disciplineId: ROAD, competitionId: id }, 40);
  const log: Row[] = [];
  for (const r of races) {
    if (!isMen(r)) { log.push({ skipped: r.CategoryCode, name: r.RaceName }); continue; }
    const e = await post("Events", { disciplineId: ROAD, raceId: r.Id });
    const events: Row[] = Array.isArray(e) ? e : e.data ?? [];
    let rows: Row[] = [];
    for (const ev of events) {
      const cls = clean(ev.EventName) ?? "Result";
      if (skip(cls)) continue;
      const all = /^(stage|general) classification$/i.test(cls) || events.length === 1;
      let team: Row | null = null;
      const list = await paged("Results", { disciplineId: ROAD, eventId: ev.EventId }, 300);
      list.forEach((x, i) => {
        const name = clean(x.IndividualDisplayName) ?? clean(x.DisplayName);
        const status = clean(x.Irm);
        let rank = parseInt(x.Rank) || null;
        let teamName = clean(x.TeamName);
        // Holdtidskørsel: kun holdets første rytter har placering og holdnavn.
        if (ev.IsTeamEvent && /^(stage|general) classification$/i.test(cls)) {
          if (rank) team = { rank, teamName };
          else if (!status && team) { rank = team.rank; teamName ??= team.teamName; }
        }
        const points = Number(x.PointPcR) || 0;
        if (!name || (!all && !points)) return;
        rows.push({ classification: cls, name, birth_date: day(x.BirthDate), nation: clean(x.NationName),
          team_name: teamName, rank, status, bib: clean(x.Bib), result: clean(x.ResultValue), points, sort: i });
      });
    }
    const stage = { id: r.Id, race_id: id, name: clean(r.RaceName) ?? "Race", category: clean(r.CategoryCode),
      stage_date: day(r.StartDate) ?? day(r.Date) };
    if (/^mixed/i.test(stage.category ?? "")) rows = await rpc("import_known", { p_rows: rows });
    if (dry) log.push({ stage, raw: r, events: events.map((x) => x.EventName), n: rows.length, first: rows[0] });
    else await rpc("import_stage", { p_stage: stage, p_rows: rows });
  }
  return log;
}

async function work() {
  const end = Date.now() + BUDGET_MS;
  let done = 0, failed = 0;
  while (Date.now() < end) {
    const id = await rpc("import_claim");
    if (!id) break;
    try { await race(id); await rpc("import_finish", { p_race: id, p_error: null }); done++; }
    catch (e) {
      const msg = String((e as Error).message ?? e);
      await rpc("import_finish", { p_race: id, p_error: msg.slice(0, 500) });
      failed++;
      if (/HTTP (403|429)/.test(msg)) return { stopped: msg, done, failed };
    }
  }
  return { done, failed };
}

// Skriver til alarmen (private.runs), om hentningen lykkedes. Må aldrig selv vælte noget.
const log = (job: string, error: string | null) => rpc("log_run", { p_job: job, p_error: error }).catch((e) => console.warn(e));

Deno.serve(async (req) => {
  let action = "";
  try {
    const key = req.headers.get("x-import-key") ?? "";
    if (!key || !(await rpc("import_check", { p_key: key }))) return new Response("Nej", { status: 401 });
    const b = await req.json();
    action = String(b.action);
    const out = b.action === "ranking" ? await ranking(b)
      : b.action === "calendar" ? await calendar(b)
      : b.action === "squads" ? await squads(b)
      : b.action === "race" ? await race(b.id, !!b.dry)
      : b.action === "work" ? await work()
      : { error: "Ukendt handling" };
    await log(action, null);
    return Response.json(out);
  } catch (e) {
    if (action) await log(action, String((e as Error).message ?? e));
    return Response.json({ error: String((e as Error).message ?? e) }, { status: 500 });
  }
});
