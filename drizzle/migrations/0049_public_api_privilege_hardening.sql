-- Defence in depth: API clients need ordinary data access, not table-management grants.
-- Only PostgreSQL-owned application tables in public are included.
-- No row data, RLS policy, ordinary DML, function or service_role grant is changed.
DO $hardening$
DECLARE
  relation record;
BEGIN
  IF current_user <> 'postgres' THEN
    RAISE EXCEPTION 'Run this reviewed migration as the existing postgres migration owner';
  END IF;

  FOR relation IN
    SELECT c.relname
    FROM pg_catalog.pg_class c
    JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relkind IN ('r', 'p')
      AND pg_catalog.pg_get_userbyid(c.relowner) = 'postgres'
    ORDER BY c.relname
  LOOP
    EXECUTE format(
      'REVOKE TRUNCATE, REFERENCES, TRIGGER ON TABLE public.%I FROM PUBLIC, anon, authenticated',
      relation.relname
    );
  END LOOP;

  ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
    REVOKE TRUNCATE, REFERENCES, TRIGGER ON TABLES FROM PUBLIC, anon, authenticated;

  -- Do not silently claim success if inherited or other grants remain.
  IF EXISTS (
    SELECT 1
    FROM pg_catalog.pg_class c
    JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
    CROSS JOIN (VALUES ('anon'), ('authenticated')) AS api(role_name)
    WHERE n.nspname = 'public'
      AND c.relkind IN ('r', 'p')
      AND pg_catalog.pg_get_userbyid(c.relowner) = 'postgres'
      AND (
        pg_catalog.has_table_privilege(api.role_name, c.oid, 'TRUNCATE')
        OR pg_catalog.has_table_privilege(api.role_name, c.oid, 'REFERENCES')
        OR pg_catalog.has_table_privilege(api.role_name, c.oid, 'TRIGGER')
      )
  ) THEN
    RAISE EXCEPTION 'Unexpected inherited public-table management privilege; review role grants';
  END IF;
END;
$hardening$;
