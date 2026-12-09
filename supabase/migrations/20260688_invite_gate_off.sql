-- Turn the invite-only sign-up gate off (2026-12-09).
--
-- The Invite friends button on Your clubhouse shares the plain site address with no
-- invite code, so friends who used it were refused an account. Until invite links
-- carry a code everywhere, anyone can sign up again.
--
-- This only removes the check on account creation. Personal invite codes, the
-- my_invite_code() and is_valid_signup_invite() functions and the code cleanup
-- trigger from 20260687 all stay. Safe to run whether or not 20260687 was applied.
--
-- To turn the gate back on later:
--   CREATE TRIGGER require_signup_invite
--     BEFORE INSERT ON auth.users
--     FOR EACH ROW EXECUTE FUNCTION public.require_signup_invite();

DROP TRIGGER IF EXISTS require_signup_invite ON auth.users;
