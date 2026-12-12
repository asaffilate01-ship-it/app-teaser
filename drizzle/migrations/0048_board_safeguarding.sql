-- Interim fail-closed safeguarding boundary. No records are deleted or altered.
-- Personal adverts remain private to their authors until reviewed adult eligibility exists.
DROP POLICY board_posts_select ON public.board_posts;
CREATE POLICY board_posts_select ON public.board_posts FOR SELECT TO authenticated
  USING (
    created_by = (SELECT auth.uid())
    OR (
      organisation_id IS NOT NULL
      AND (
        (status = 'open' AND expires_at > now())
        OR public.is_event_manager(organisation_id)
      )
    )
  );

DROP POLICY board_posts_insert ON public.board_posts;
CREATE POLICY board_posts_insert ON public.board_posts FOR INSERT TO authenticated
  WITH CHECK (
    created_by = (SELECT auth.uid())
    AND organisation_id IS NOT NULL
    AND kind IN ('players_wanted', 'match_wanted')
    AND public.is_event_manager(organisation_id)
    AND status = 'open'
    AND expires_at > now()
    AND expires_at <= now() + interval '30 days'
  );

-- A member can close an authorised open post but cannot change its identity,
-- creator, club, kind, expiry or content. Existing personal adverts can be closed.
-- Hosted default table grants also include TRUNCATE, which is outside RLS.
-- Explicitly reduce browser-role privileges to the actual workflow.
REVOKE ALL ON public.board_posts FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.board_posts TO authenticated;
GRANT UPDATE (status) ON public.board_posts TO authenticated;

DROP POLICY board_posts_update ON public.board_posts;
CREATE POLICY board_posts_update ON public.board_posts FOR UPDATE TO authenticated
  USING (
    status = 'open'
    AND (
      created_by = (SELECT auth.uid())
      OR (organisation_id IS NOT NULL AND public.is_event_manager(organisation_id))
    )
  )
  WITH CHECK (
    status = 'closed'
    AND (
      created_by = (SELECT auth.uid())
      OR (organisation_id IS NOT NULL AND public.is_event_manager(organisation_id))
    )
  );
