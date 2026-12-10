-- Restore the app's table permissions (2026-12-10).
--
-- On 2026-12-10 the app's database roles lost their table privileges: signed-in
-- members got "permission denied for table trips", group stats and invite links
-- failed, and the anon key was refused on trips, rounds, groups, profiles, scores
-- and the rest. None of our migrations revoke table privileges, so this came from
-- outside them (a dashboard setting or a platform change).
--
-- This puts back Supabase's standard privileges. Who can see which rows is still
-- decided by each table's row-level security policies, which are untouched.
--   * Tables with row-level security on: anon and authenticated get read and write
--     privileges, as Supabase grants by default; the policies do the filtering.
--   * Tables and views without row-level security: authenticated only, never anon.
--   * service_role (the Netlify functions) gets everything.
--   * Sequences: usage for all three. Functions are left alone: their grants are
--     still in place and some are deliberately closed to anon.
--   * Default privileges, so tables created later get the same grants.
--
-- Safe to run more than once. The query at the end lists any table without
-- row-level security so it can be reviewed.

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT c.oid::regclass AS rel, c.relrowsecurity AS rls
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p', 'v', 'm')
  LOOP
    EXECUTE format('GRANT ALL ON %s TO service_role', r.rel);
    IF r.rls THEN
      EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON %s TO anon, authenticated', r.rel);
    ELSE
      EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON %s TO authenticated', r.rel);
    END IF;
  END LOOP;
END $$;

GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated, service_role;

ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO anon, authenticated, service_role;

-- Review: tables and views in public without row-level security.
SELECT c.relname AS no_row_level_security, CASE c.relkind WHEN 'v' THEN 'view' WHEN 'm' THEN 'materialized view' ELSE 'table' END AS kind
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p', 'v', 'm') AND NOT c.relrowsecurity
ORDER BY 1;
