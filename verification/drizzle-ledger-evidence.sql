-- Read-only, on the existing CricLume Lovable-connected database only.
-- An operator must independently verify the actual project and deployed release.
-- Add projectRef and releaseSha to this JSON before supplying it to the protected gate.
SELECT json_build_object(
  'checkedAt', to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
  'migrations', coalesce(
    json_agg(json_build_object('createdAt', created_at::text, 'sha256', hash) ORDER BY created_at, id),
    '[]'::json
  )
) AS ledger_evidence
FROM drizzle.__drizzle_migrations;
