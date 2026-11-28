-- Carry old Supabase passwords over so existing users can log in with the SAME password.
-- Supabase stores bcrypt hashes ($2a$...) in auth.users.encrypted_password; bcryptjs verifies them as-is.
--
-- 1) In Supabase SQL editor, export:
--      select id, email, encrypted_password from auth.users;
--    (email looks like <phone>@plu.local)
-- 2) Load that export into Neon as a temp table, then run the UPDATE below.

create table if not exists tmp_supabase_auth (
  id uuid, email text, encrypted_password text
);
-- \copy tmp_supabase_auth from 'auth_users.csv' csv header

-- Match by id (public.users.id was the Supabase auth user id)
update users u
set password_hash = t.encrypted_password
from tmp_supabase_auth t
where u.id = t.id
  and u.password_hash is null;

-- Check: users who still cannot log in
select count(*) as users_without_password from users where password_hash is null;

drop table tmp_supabase_auth;
