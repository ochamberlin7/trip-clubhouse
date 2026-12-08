-- Invite-only sign-up (beta).
--
-- A new account can only be created with a valid invite code, carried in the
-- sign-up call's user metadata as `invite_code`. Any of these counts:
--   1. a trip's invite link token   (trips.invite_token, the /join/:token link)
--   2. a pending group invitation   (invitations.token, the /invite/:token link)
--   3. a member's personal invite   (app_invite_codes.code, the /signup?code= link)
-- Every signed-in user gets a personal code (Profile > Invite a friend), so anyone
-- already in the app can bring someone in, not just the owner.
--
-- Accounts the owner invites from the Supabase dashboard (invited_at set) skip the
-- check. Existing accounts and sign-ins are unaffected.
--
-- To turn the gate off later (personal links keep working, just not required):
--   DROP TRIGGER require_signup_invite ON auth.users;

-- 3. Personal invite codes: one per user, created on first ask.
-- No foreign key to auth.users on purpose: delete_my_account (20260686) refuses
-- to run while any NOT NULL column points at the user. The code is removed with
-- the account by the trigger below instead.
CREATE TABLE IF NOT EXISTS public.app_invite_codes (
  user_id    uuid PRIMARY KEY,
  code       text NOT NULL UNIQUE DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 12),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.app_invite_codes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "app_invite_codes_select_own" ON public.app_invite_codes;
CREATE POLICY "app_invite_codes_select_own" ON public.app_invite_codes
  FOR SELECT USING (user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.drop_invite_code_with_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  DELETE FROM app_invite_codes WHERE user_id = OLD.id;
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS drop_invite_code_with_user ON auth.users;
CREATE TRIGGER drop_invite_code_with_user
  AFTER DELETE ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.drop_invite_code_with_user();

-- The signed-in user's personal code (created if missing).
CREATE OR REPLACE FUNCTION public.my_invite_code()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_code text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'not signed in';
  END IF;
  INSERT INTO app_invite_codes (user_id) VALUES (auth.uid())
    ON CONFLICT (user_id) DO NOTHING;
  SELECT code INTO v_code FROM app_invite_codes WHERE user_id = auth.uid();
  RETURN v_code;
END;
$$;

REVOKE ALL ON FUNCTION public.my_invite_code() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.my_invite_code() TO authenticated;

-- True when the code is any of the three kinds above. Callable before sign-in so
-- the sign-up page can show the form or the "invite only" message. Returns only a
-- yes/no, never which trip or group the code belongs to.
CREATE OR REPLACE FUNCTION public.is_valid_signup_invite(p_code text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT coalesce(length(trim(p_code)) > 0, false) AND (
       EXISTS (SELECT 1 FROM trips WHERE invite_token::text = trim(p_code))
    OR EXISTS (SELECT 1 FROM invitations WHERE token::text = trim(p_code) AND status = 'pending')
    OR EXISTS (SELECT 1 FROM app_invite_codes WHERE code = trim(p_code))
  );
$$;

REVOKE ALL ON FUNCTION public.is_valid_signup_invite(text) FROM public;
GRANT EXECUTE ON FUNCTION public.is_valid_signup_invite(text) TO anon, authenticated;

-- The gate itself, on account creation. Runs in the database, so it holds even
-- if someone calls the auth API directly instead of using the app.
CREATE OR REPLACE FUNCTION public.require_signup_invite()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.invited_at IS NOT NULL THEN
    RETURN NEW; -- invited from the Supabase dashboard
  END IF;
  IF NOT public.is_valid_signup_invite(NEW.raw_user_meta_data ->> 'invite_code') THEN
    RAISE EXCEPTION 'invite_required: Trip Clubhouse is invite only for now';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS require_signup_invite ON auth.users;
CREATE TRIGGER require_signup_invite
  BEFORE INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.require_signup_invite();
