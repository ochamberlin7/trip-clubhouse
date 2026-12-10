-- Turn the invite-only sign-up gate back on (2026-12-10).
--
-- 20260688 dropped it because Invite friends on Your clubhouse shared the plain site
-- address. That button now shares the member's personal invite link
-- (/signup?code=...), so a new account again needs a valid invite code: a member's
-- personal code, a trip link token or a pending group invitation (see 20260687,
-- which must already be applied; it is).
--
-- To turn it off again: DROP TRIGGER IF EXISTS require_signup_invite ON auth.users;

DROP TRIGGER IF EXISTS require_signup_invite ON auth.users;
CREATE TRIGGER require_signup_invite
  BEFORE INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.require_signup_invite();
