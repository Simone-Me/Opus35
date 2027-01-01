-- Privacy (RLS) checks for Opus35.
-- Run it all at once in the Supabase SQL editor after any change to tables,
-- policies or functions. It creates two test users, stops with an error at the
-- first failed check, and always undoes everything at the end.

begin;

insert into auth.users (id, email)
values
  ('00000000-0000-0000-0000-0000000000a1', 'rls-a@example.com'),
  ('00000000-0000-0000-0000-0000000000b2', 'rls-b@example.com');

-- 1) RLS is enabled on every table
do $$
declare
  v_open text;
begin
  select string_agg(tablename, ', ') into v_open
  from pg_tables
  where schemaname = 'public' and not rowsecurity;

  assert v_open is null, 'RLS is disabled on: ' || v_open;
end;
$$;

-- From here on, act as a signed-in user: the default role skips every policy.
set local role authenticated;

-- 2) User A writes private data
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);

insert into public.profile_notes (user_id, note)
values ('00000000-0000-0000-0000-0000000000a1', 'private');
insert into public.user_logs (user_id, work_id, categories)
select '00000000-0000-0000-0000-0000000000a1', id, array['favorite'] from public.works limit 1;
insert into public.composer_notes (user_id, composer_id, note)
select '00000000-0000-0000-0000-0000000000a1', id, 'private' from public.composers limit 1;

do $$
begin
  assert (select count(*) from public.works) > 0, 'The catalog is not readable';
  assert (select count(*) from public.profiles) = 1, 'A sees other profiles';
  assert (select count(*) from public.profile_notes) = 1, 'A cannot read own notes';
  assert (select count(*) from public.user_logs) = 1, 'A cannot read own journal';
end;
$$;

-- 3) User B can neither read nor change it
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b2', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}', true);

do $$
declare
  v_a constant uuid := '00000000-0000-0000-0000-0000000000a1';
  v_rows integer;
  v_blocked boolean;
begin
  assert not exists (select from public.profiles where id = v_a), 'B reads the profile of A';
  assert not exists (select from public.user_logs where user_id = v_a), 'B reads the journal of A';
  assert not exists (select from public.profile_notes where user_id = v_a), 'B reads the notes of A';
  assert not exists (select from public.composer_notes where user_id = v_a), 'B reads the composer notes of A';
  assert not exists (select from public.daily_recommendations where user_id = v_a), 'B reads the recommendations of A';

  update public.profiles set display_name = 'changed by b' where id = v_a;
  get diagnostics v_rows = row_count;
  assert v_rows = 0, 'B changes the profile of A';

  delete from public.user_logs where user_id = v_a;
  get diagnostics v_rows = row_count;
  assert v_rows = 0, 'B deletes the journal of A';

  v_blocked := false;
  begin
    insert into public.profile_notes (user_id, note) values (v_a, 'by b');
  exception when insufficient_privilege then
    v_blocked := true;
  end;
  assert v_blocked, 'B writes notes for A';

  -- Invitations are reachable only through functions.
  v_blocked := false;
  begin
    select count(*) into v_rows from public.concert_invitations;
    v_blocked := v_rows = 0;
  exception when insufficient_privilege then
    v_blocked := true;
  end;
  assert v_blocked, 'Invitations are readable directly';

  -- Catalog requests are reachable only through functions.
  v_blocked := false;
  begin
    select count(*) into v_rows from public.catalog_request_users;
    v_blocked := v_rows = 0;
  exception when insufficient_privilege then
    v_blocked := true;
  end;
  assert v_blocked, 'Catalog requests are readable directly';

  perform public.request_catalog_works('[{"composer": "Rls", "title": "Rls"}]');
  v_blocked := false;
  begin
    perform public.get_open_catalog_requests();
  exception when raise_exception then
    v_blocked := true;
  end;
  assert v_blocked, 'B reads the requests of everybody';

  v_blocked := false;
  begin
    perform public.resolve_catalog_request(gen_random_uuid(), null);
  exception when raise_exception then
    v_blocked := sqlerrm like 'Only the creator%';
  end;
  assert v_blocked, 'B answers catalog requests';

  v_blocked := false;
  begin
    insert into public.app_admins (user_id) values ('00000000-0000-0000-0000-0000000000b2');
  exception when insufficient_privilege then
    v_blocked := true;
  end;
  assert v_blocked, 'B becomes the admin';
end;
$$;

select 'All privacy checks passed' as result;

rollback;
