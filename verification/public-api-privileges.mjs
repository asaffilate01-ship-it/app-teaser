import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

const db = new PGlite();
const migration = await readFile(
  new URL("../drizzle/migrations/0049_public_api_privilege_hardening.sql", import.meta.url),
  "utf8",
);
const managed = ["TRUNCATE", "REFERENCES", "TRIGGER"];
const data = ["SELECT", "INSERT", "UPDATE", "DELETE"];

async function privilege(role, table, grant) {
  const result = await db.query("select has_table_privilege($1,$2,$3) as allowed", [
    role,
    table,
    grant,
  ]);
  return result.rows[0].allowed;
}

async function checkApi(table) {
  for (const role of ["anon", "authenticated"]) {
    for (const grant of managed) assert.equal(await privilege(role, table, grant), false);
    for (const grant of data) assert.equal(await privilege(role, table, grant), true);
  }
  for (const grant of [...managed, ...data])
    assert.equal(await privilege("service_role", table, grant), true);
}

try {
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create role fixture_inherited;
    create schema fixture_private;
    create table public.fixture_public(id integer primary key);
    create table public."fixture unusual name"(id integer);
    create table fixture_private.fixture_untouched(id integer);
    alter table public.fixture_public enable row level security;
    create policy fixture_read on public.fixture_public for select to authenticated using (true);
    insert into public.fixture_public values(1);
    grant all on public.fixture_public to public, anon, authenticated, service_role;
    grant all on public."fixture unusual name" to anon, authenticated, service_role;
    grant all on fixture_private.fixture_untouched to anon, authenticated;
    alter default privileges for role postgres in schema public
      grant all on tables to anon, authenticated, service_role;
  `);

  await db.exec(migration);
  await checkApi("public.fixture_public");
  await checkApi('public."fixture unusual name"');
  assert.equal(await privilege("anon", "fixture_private.fixture_untouched", "TRUNCATE"), true);
  const rows = await db.query("select id from public.fixture_public");
  assert.deepEqual(rows.rows, [{ id: 1 }]);
  const rls = await db.query(
    "select relrowsecurity from pg_class where oid='public.fixture_public'::regclass",
  );
  assert.equal(rls.rows[0].relrowsecurity, true);

  await db.exec("create table public.fixture_future(id integer)");
  await checkApi("public.fixture_future");
  const effectiveColumns = await db.query(
    "select has_any_column_privilege('anon','public.fixture_future','REFERENCES') as anon_refs,has_any_column_privilege('authenticated','public.fixture_public','REFERENCES') as auth_refs",
  );
  assert.deepEqual(effectiveColumns.rows, [{ anon_refs: false, auth_refs: false }]);
  // Demonstrate why the hosted audit inspects explicit column ACLs as well as table ACLs.
  await db.exec("grant references(id) on public.fixture_public to anon");
  assert.equal(await privilege("anon", "public.fixture_public", "REFERENCES"), false);
  const columnOnly = await db.query(
    "select has_any_column_privilege('anon','public.fixture_public','REFERENCES') as allowed",
  );
  assert.equal(columnOnly.rows[0].allowed, true);
  await db.exec("revoke references(id) on public.fixture_public from anon");
  // Schema-scoped REVOKE cannot undo a global default. The existing hosted review
  // confirms none, but make that deployment prerequisite explicit in the fixture.
  await db.exec("alter default privileges for role postgres grant truncate on tables to anon");
  await db.exec(migration);
  await db.exec("create table public.fixture_global_default(id integer)");
  assert.equal(await privilege("anon", "public.fixture_global_default", "TRUNCATE"), true);
  await db.exec("alter default privileges for role postgres revoke truncate on tables from anon");
  await db.exec(migration);
  await checkApi("public.fixture_global_default");

  // Re-running the migration is safe; unexpected inherited grants are not silently accepted.
  await db.exec(migration);
  await db.exec("grant truncate on public.fixture_public to fixture_inherited");
  await db.exec("grant fixture_inherited to authenticated");
  await assert.rejects(() => db.exec(migration), /Unexpected inherited/);
  await db.exec("revoke fixture_inherited from authenticated");
  await db.exec(migration);
  await checkApi("public.fixture_public");
  console.log("Public API privilege boundary, data preservation and future table defaults passed.");
} finally {
  await db.close();
}
