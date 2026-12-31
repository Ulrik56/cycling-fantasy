// Udleverer databasen side for side til to modtagere og ingen andre:
// 1) GitHub-arkivet Ulrik56/cykelmanager-backup (privat). GitHub skriver under på, hvem der spørger, så ingen nøgle skal gemmes.
// 2) Testdatabasen, som kun må få sportsdata. Den viser en nøgle, som vi kun kender aftrykket af.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import { createRemoteJWKSet, jwtVerify } from "npm:jose@5.9.6";

const ISSUER = "https://token.actions.githubusercontent.com";
const JWKS = createRemoteJWKSet(new URL(`${ISSUER}/.well-known/jwks`));
const REPO = { id: "1518261841", owner: "194787546" };
const TEST_KEY_SHA256 = "ce5945b4dd6725e91d590b5b455ca2bb40496b9745d6656a7f6e77bee7f5a4bb";
const SPORT = ["public.seasons", "public.cyclists", "public.riders", "public.squads", "public.races", "public.stages",
  "public.results", "public.site_content", "private.retired", "private.penalties", "private.uci_ranking", "private.import_queue"];

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

async function fromBackupRepo(req: Request) {
  const token = /^Bearer (.+)$/.exec(req.headers.get("authorization") ?? "")?.[1];
  if (!token) return false;
  try {
    const { payload: p } = await jwtVerify(token, JWKS, { issuer: ISSUER, audience: "cykelmanager-backup" });
    return p.repository_id === REPO.id && p.repository_owner_id === REPO.owner
      && p.repository_visibility === "private" && p.ref === "refs/heads/main";
  } catch { return false; }
}
async function fromTestDatabase(req: Request) {
  const key = req.headers.get("x-test-key") ?? "";
  if (key.length < 32) return false;
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key));
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("") === TEST_KEY_SHA256;
}

Deno.serve(async (req) => {
  const q = new URL(req.url).searchParams;
  const table = q.get("table") ?? "";
  const ok = (SPORT.includes(table) && await fromTestDatabase(req)) || await fromBackupRepo(req);
  if (!ok) return new Response("Nej", { status: 401 });
  // Når backuppen er hentet, spørger arkivet, om alt andet også kører.
  if (table === "status") {
    const { data, error } = await db.rpc("backup_done");
    return error ? Response.json({ error: error.message }, { status: 500 }) : Response.json(data);
  }
  const { data, error } = await db.rpc("backup_page", { p_table: table, p_offset: Number(q.get("offset")) || 0, p_limit: Number(q.get("limit")) || 5000 });
  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json(data);
});
