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

-- Global defaults cannot be removed by a per-schema default privilege REVOKE.
-- Report the relevant direct defaults separately before authorising migration 0049.
SELECT
  CASE WHEN d.defaclnamespace = 0 THEN '(global)' ELSE n.nspname END AS default_scope,
  count(*) AS direct_api_management_default_grants
FROM pg_catalog.pg_default_acl d
LEFT JOIN pg_catalog.pg_namespace n ON n.oid = d.defaclnamespace
CROSS JOIN LATERAL pg_catalog.aclexplode(d.defaclacl) acl
WHERE d.defaclobjtype = 'r'
  AND pg_catalog.pg_get_userbyid(d.defaclrole) = 'postgres'
  AND (d.defaclnamespace = 0 OR n.nspname = 'public')
  AND acl.privilege_type IN ('TRUNCATE', 'REFERENCES', 'TRIGGER')
  AND (acl.grantee = 0 OR pg_catalog.pg_get_userbyid(acl.grantee) IN ('anon', 'authenticated'))
GROUP BY 1
ORDER BY 1;

-- Table-level REVOKE does not necessarily remove independently granted column privileges.
SELECT
  count(DISTINCT c.oid) FILTER (
    WHERE has_any_column_privilege('anon', c.oid, 'REFERENCES')
       OR has_any_column_privilege('authenticated', c.oid, 'REFERENCES')
  ) AS effective_api_column_reference_tables
FROM pg_catalog.pg_class c
JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p');

SELECT count(DISTINCT c.oid) AS direct_api_column_reference_tables
FROM pg_catalog.pg_class c
JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
JOIN pg_catalog.pg_attribute a ON a.attrelid = c.oid
CROSS JOIN LATERAL pg_catalog.aclexplode(a.attacl) acl
WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p')
  AND a.attnum > 0 AND NOT a.attisdropped
  AND acl.privilege_type = 'REFERENCES'
  AND (acl.grantee = 0 OR pg_catalog.pg_get_userbyid(acl.grantee) IN ('anon', 'authenticated'));

SELECT
  count(*) FILTER (
    WHERE a.attname <> 'status'
      AND has_column_privilege('authenticated', a.attrelid, a.attnum, 'UPDATE')
  ) AS unexpected_api_board_update_columns,
  count(*) FILTER (
    WHERE has_column_privilege('anon', a.attrelid, a.attnum, 'SELECT')
  ) AS anon_board_read_columns
FROM pg_catalog.pg_attribute a
WHERE a.attrelid = 'public.board_posts'::regclass
  AND a.attnum > 0 AND NOT a.attisdropped;

-- Inspect the actual validated check constraint; do not assume it is present from source.
SELECT conname, convalidated, pg_catalog.pg_get_constraintdef(oid) AS definition
FROM pg_catalog.pg_constraint
WHERE conrelid = 'public.board_posts'::regclass
  AND contype = 'c'
  AND pg_catalog.pg_get_constraintdef(oid) LIKE '%player_available%'
ORDER BY conname;
