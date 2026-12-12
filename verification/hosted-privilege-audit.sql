-- Read-only aggregate verification after the authorised Drizzle migration.
-- Run on the existing CricLume project only. Do not output customer records or credentials.
SELECT
  count(*) AS public_tables,
  count(*) FILTER (WHERE c.relrowsecurity) AS rls_enabled,
  count(*) FILTER (
    WHERE has_table_privilege('anon', c.oid, 'TRUNCATE')
      OR has_table_privilege('authenticated', c.oid, 'TRUNCATE')
  ) AS api_truncate_tables,
  count(*) FILTER (
    WHERE has_table_privilege('anon', c.oid, 'REFERENCES')
      OR has_table_privilege('authenticated', c.oid, 'REFERENCES')
  ) AS api_references_tables,
  count(*) FILTER (
    WHERE has_table_privilege('anon', c.oid, 'TRIGGER')
      OR has_table_privilege('authenticated', c.oid, 'TRIGGER')
  ) AS api_trigger_tables
FROM pg_catalog.pg_class c
JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p');

SELECT
  count(*) AS drizzle_migrations,
  max(created_at) AS last_migration_timestamp
FROM drizzle.__drizzle_migrations;

SELECT
  has_table_privilege('anon', 'public.board_posts', 'SELECT') AS anon_board_select,
  has_column_privilege('authenticated', 'public.board_posts', 'created_by', 'UPDATE')
    AS api_board_creator_update,
  has_column_privilege('authenticated', 'public.board_posts', 'status', 'UPDATE')
    AS api_board_status_update;
