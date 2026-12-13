import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

const db = new PGlite();
const user = "a1000000-0000-4000-8000-000000000001";
const org = "a2000000-0000-4000-8000-000000000001";
const match = "a3000000-0000-4000-8000-000000000001";
const tenant = "a4000000-0000-4000-8000-000000000001";
const first = "2026-12-12T12:00:00.000Z";
const second = "2026-12-12T12:01:00.000Z";

try {
  await db.exec(`
    create schema auth;
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    grant usage on schema public, auth to service_role, authenticated, anon;
    create table auth.users(id uuid primary key);
    create table public.organisations(id uuid primary key);
    create table public.matches(
      id uuid primary key, owner_organisation_id uuid, updated_at timestamptz
    );
    grant select on public.matches to service_role;
  `);
  await db.query("insert into auth.users values($1)", [user]);
  await db.query("insert into public.organisations values($1)", [org]);
  await db.query("insert into public.matches values($1,$2,$3)", [match, org, first]);
  for (const path of [
    "../supabase/migrations/20261016153000_criclume_omniqora_intelligence.sql",
    "../supabase/migrations/20261016180000_criclume_omniqora_atomic_requests.sql",
    "../supabase/migrations/20261025091500_criclume_budgeted_receipts_v1.sql",
    "../drizzle/migrations/0050_omniqora_cross_revision_admission.sql",
  ])
    await db.exec(await readFile(new URL(path, import.meta.url), "utf8"));

  await db.query(
    "insert into public.criclume_omniqora_links(organisation_id,omniqora_tenant_id,enabled,approved_by,approved_at) values($1,$2,true,$3,now())",
    [org, tenant, user],
  );

  async function claim(revision, task = "match_insights", legacy = false, role = "service_role") {
    await db.exec("begin; set local role " + role);
    try {
      const fn = legacy ? "claim_criclume_omniqora_run" : "claim_criclume_omniqora_run_v2";
      const result = await db.query("select public." + fn + "($1,$2,$3,$4,$5,$6) as receipt", [
        org,
        match,
        tenant,
        task,
        revision,
        user,
      ]);
      await db.exec("commit");
      return result.rows[0].receipt;
    } catch (error) {
      await db.exec("rollback");
      throw error;
    }
  }

  const original = await claim(first);
  assert.equal(original.reused, false);
  const replay = await claim(first);
  assert.equal(replay.requestId, original.requestId);
  assert.equal(replay.reused, true);
  await db.query("update public.matches set updated_at=$1 where id=$2", [second, match]);
  for (const status of [
    "starting",
    "queued",
    "running",
    "waiting_review",
    "reconcile_required",
    "stale",
  ]) {
    await db.query("update public.criclume_omniqora_runs set status=$1 where id=$2", [
      status,
      original.requestId,
    ]);
    await assert.rejects(() => claim(second), /CRICLUME_AI_UNRESOLVED_PRIOR_REQUEST/);
    await assert.rejects(
      () => claim(second, "match_insights", true),
      /CRICLUME_AI_UNRESOLVED_PRIOR_REQUEST/,
    );
  }
  const unrelated = await claim(second, "bowling_coach");
  assert.equal(unrelated.reused, false);
  await db.query("update public.criclume_omniqora_runs set status='completed' where id=$1", [
    original.requestId,
  ]);
  const reviewed = await claim(second);
  assert.equal(reviewed.reused, false);
  assert.notEqual(reviewed.requestId, original.requestId);
  await assert.rejects(
    () => claim(second, "training_plan", false, "authenticated"),
    (error) => error.code === "42501",
  );
  await assert.rejects(() => claim(first), /CRICLUME_AI_MATCH_CHANGED/);
  console.log(
    "AI admission: replay, cross-revision unresolved reservation, and API role gates passed.",
  );
} finally {
  await db.close();
}
