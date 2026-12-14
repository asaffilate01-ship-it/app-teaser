import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

const db = new PGlite();
const a = "a1000000-0000-4000-8000-000000000001";
const b = "a1000000-0000-4000-8000-000000000002";
const c = "a1000000-0000-4000-8000-000000000003";
const org = "a2000000-0000-4000-8000-000000000001";
const other = "a2000000-0000-4000-8000-000000000002";
const privateId = "a3000000-0000-4000-8000-000000000001";
const clubId = "a3000000-0000-4000-8000-000000000002";
try {
  await db.exec(`
    create schema auth;
    create role authenticated;
    create role anon;
    create role service_role bypassrls;
    grant usage on schema public, auth to authenticated, anon, service_role;
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    create table public.organisations(id uuid primary key);
    create table public.fixture_event_managers(organisation_id uuid, user_id uuid);
    create function public.is_event_manager(p_org uuid) returns boolean
      language sql stable security definer set search_path = '' as
      $$ select exists(select 1 from public.fixture_event_managers
        where organisation_id = p_org and user_id = auth.uid()) $$;
  `);
  for (const id of [org, other])
    await db.query("insert into public.organisations values($1)", [id]);
  for (const [o, u] of [
    [org, a],
    [other, b],
  ])
    await db.query("insert into public.fixture_event_managers values($1,$2)", [o, u]);
  // Use the actual original Drizzle board DDL and policies; unrelated office
  // tables are not needed for this isolated policy contract.
  const original = await readFile(
    new URL("../drizzle/migrations/0040_gaps_club_admin_comms.sql", import.meta.url),
    "utf8",
  );
  const start = original.indexOf("CREATE TABLE public.board_posts");
  const end = original.indexOf("DROP TRIGGER IF EXISTS audit_point_adjustments", start);
  assert.ok(start >= 0 && end > start);
  await db.exec(original.slice(start, end));
  // Verify the existing, validated kind/organisation invariant independently of RLS.
  const invalidKindScope = (error) => error.code === "23514";
  await assert.rejects(
    () =>
      db.query(
        "insert into public.board_posts(organisation_id,kind,title,poster_name,created_by) values($1,'player_available','Invalid personal scope','Fixture',$2)",
        [org, c],
      ),
    invalidKindScope,
  );
  await assert.rejects(
    () =>
      db.query(
        "insert into public.board_posts(kind,title,poster_name,created_by) values('match_wanted','Missing club scope','Fixture',$1)",
        [a],
      ),
    invalidKindScope,
  );
  const scopeConstraints = await db.query(
    "select convalidated,pg_get_constraintdef(oid) as definition from pg_constraint where conrelid='public.board_posts'::regclass and contype='c'",
  );
  assert.ok(
    scopeConstraints.rows.some(
      (row) =>
        row.convalidated &&
        row.definition.includes("player_available") &&
        row.definition.includes("organisation_id IS NULL"),
    ),
  );
  // Mirror the broad default hosted grants confirmed by read-only inspection.
  await db.exec("grant all on public.board_posts to anon, authenticated");
  await db.query(
    "insert into public.board_posts(id,kind,title,poster_name,created_by,contact) values($1,'player_available','Fixture personal','Fixture',$2,'private fixture contact')",
    [privateId, c],
  );
  await db.query(
    "insert into public.board_posts(id,organisation_id,kind,title,poster_name,created_by) values($1,$2,'match_wanted','Fixture club','Fixture',$3)",
    [clubId, org, a],
  );
  await db.exec(
    await readFile(
      new URL("../drizzle/migrations/0048_board_safeguarding.sql", import.meta.url),
      "utf8",
    ),
  );
  async function asUser(user, fn, role = "authenticated") {
    await db.exec("begin; set local role " + role);
    await db.query("select set_config('request.jwt.claim.sub',$1,true)", [user]);
    try {
      const result = await fn();
      await db.exec("commit");
      return result;
    } catch (error) {
      await db.exec("rollback");
      throw error;
    }
  }
  const rows = (user) =>
    asUser(user, () => db.query("select id from public.board_posts order by id"));
  const columnPrivileges = await db.query(
    "select attname,has_column_privilege('authenticated',attrelid,attnum,'UPDATE') as writable,has_column_privilege('anon',attrelid,attnum,'SELECT') as public_read from pg_attribute where attrelid='public.board_posts'::regclass and attnum>0 and not attisdropped",
  );
  assert.deepEqual(
    columnPrivileges.rows.filter((row) => row.writable).map((row) => row.attname),
    ["status"],
  );
  assert.equal(
    columnPrivileges.rows.some((row) => row.public_read),
    false,
  );
  assert.deepEqual(
    (await rows(a)).rows.map((r) => r.id),
    [clubId],
  );
  assert.deepEqual(
    (await rows(b)).rows.map((r) => r.id),
    [clubId],
  );
  assert.deepEqual(
    (await rows(c)).rows.map((r) => r.id),
    [privateId, clubId],
  );
  const denied = (e) => e.code === "42501";
  await assert.rejects(
    () =>
      asUser(c, () =>
        db.query(
          "insert into public.board_posts(kind,title,poster_name) values('player_available','Unverified','Fixture')",
        ),
      ),
    denied,
  );
  await assert.rejects(
    () =>
      asUser(b, () =>
        db.query(
          "insert into public.board_posts(organisation_id,kind,title,poster_name) values($1,'match_wanted','Wrong club','Fixture')",
          [org],
        ),
      ),
    denied,
  );
  await assert.rejects(
    () =>
      asUser(a, () =>
        db.query(
          "insert into public.board_posts(organisation_id,kind,title,poster_name,expires_at) values($1,'match_wanted','Invalid expiry','Fixture',now()+interval '31 days')",
          [org],
        ),
      ),
    denied,
  );
  const created = await asUser(a, () =>
    db.query(
      "insert into public.board_posts(organisation_id,kind,title,poster_name) values($1,'match_wanted','Valid club advert','Fixture') returning id",
      [org],
    ),
  );
  assert.equal(created.rows.length, 1);
  for (const [statement, args] of [
    ["update public.board_posts set created_by=$1 where id=$2", [b, clubId]],
    ["update public.board_posts set organisation_id=$1 where id=$2", [other, clubId]],
    ["update public.board_posts set contact='changed' where id=$1", [clubId]],
  ])
    await assert.rejects(() => asUser(a, () => db.query(statement, args)), denied);
  assert.equal(
    (
      await asUser(b, () =>
        db.query("update public.board_posts set status='closed' where id=$1 returning id", [
          clubId,
        ]),
      )
    ).rows.length,
    0,
  );
  assert.equal(
    (
      await asUser(a, () =>
        db.query("update public.board_posts set status='closed' where id=$1 returning id", [
          clubId,
        ]),
      )
    ).rows.length,
    1,
  );
  assert.equal(
    (
      await asUser(a, () =>
        db.query("update public.board_posts set status='open' where id=$1 returning id", [clubId]),
      )
    ).rows.length,
    0,
  );
  assert.equal(
    (
      await asUser(c, () =>
        db.query("update public.board_posts set status='closed' where id=$1 returning id", [
          privateId,
        ]),
      )
    ).rows.length,
    1,
  );
  assert.equal(
    (await asUser(b, () => db.query("select id from public.board_posts where id=$1", [privateId])))
      .rows.length,
    0,
  );
  await assert.rejects(
    () => asUser("", () => db.query("select id from public.board_posts"), "anon"),
    denied,
  );
  await assert.rejects(() => asUser(a, () => db.exec("truncate public.board_posts")), denied);
  await assert.rejects(
    () => asUser("", () => db.exec("truncate public.board_posts"), "anon"),
    denied,
  );
  assert.equal(
    (await db.query("select count(*)::int as count from public.board_posts")).rows[0].count,
    3,
  );
  console.log(
    "Board safeguards: personal privacy, club scope, bounded publication, immutable ownership, closure and anonymous denial passed.",
  );
} finally {
  await db.close();
}
