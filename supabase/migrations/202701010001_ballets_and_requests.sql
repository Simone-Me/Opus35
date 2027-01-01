-- Ballets, choreographers and catalog requests. Safe to run more than once.
-- After it, run supabase/catalog_additions.sql.

-- -------------------------------------------------------- catalog additions

-- Works added by hand have no OpenOpus id.
alter table public.composers alter column openopus_id drop not null;
alter table public.works alter column openopus_id drop not null;

-- Dance shows without a classical work are listed under their choreographer,
-- who is kept out of the statistics on composers.
alter table public.composers add column if not exists role text not null default 'composer';
alter table public.composers drop constraint if exists composers_role_allowed;
alter table public.composers add constraint composers_role_allowed
  check (role in ('composer', 'choreographer'));

-- Devices keep a copy of the works: this tells them when it is out of date.
alter table public.composers
  add column if not exists works_updated_at timestamptz not null default now();

create or replace function public.touch_composers()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.composers
  set works_updated_at = now()
  where id in (select composer_id from changed_works);
  return null;
end;
$$;

drop trigger if exists touch_composers_on_insert on public.works;
create trigger touch_composers_on_insert
after insert on public.works
referencing new table as changed_works
for each statement execute procedure public.touch_composers();

drop trigger if exists touch_composers_on_update on public.works;
create trigger touch_composers_on_update
after update on public.works
referencing new table as changed_works
for each statement execute procedure public.touch_composers();

drop trigger if exists touch_composers_on_delete on public.works;
create trigger touch_composers_on_delete
after delete on public.works
referencing old table as changed_works
for each statement execute procedure public.touch_composers();

-- --------------------------------------------------------- catalog requests

-- Who answers the requests. Filled by hand in the SQL editor:
-- insert into public.app_admins (user_id) select id from auth.users where email = '...';
create table if not exists public.app_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);

-- One row per missing work, whoever asks for it.
create table if not exists public.catalog_requests (
  id uuid primary key default gen_random_uuid(),
  match_key text unique not null,
  composer_name text not null default '',
  title text not null,
  status text not null default 'open',
  work_id uuid references public.works(id) on delete set null,
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  constraint catalog_requests_status check (status in ('open', 'added', 'declined')),
  constraint catalog_requests_length check (
    char_length(title) between 1 and 200 and char_length(composer_name) <= 120
  )
);

create table if not exists public.catalog_request_users (
  request_id uuid not null references public.catalog_requests(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  answer_seen boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (request_id, user_id)
);

create index if not exists idx_catalog_requests_work on public.catalog_requests(work_id);
create index if not exists idx_catalog_request_users_user on public.catalog_request_users(user_id);

-- No policies on purpose: clients can only use the functions below.
alter table public.app_admins enable row level security;
alter table public.catalog_requests enable row level security;
alter table public.catalog_request_users enable row level security;

create or replace function public.is_app_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.app_admins where user_id = auth.uid());
$$;

-- p_items: [{"composer": "...", "title": "..."}]. Returns one row per item, in
-- the same order. The admin never sees who asked.
create or replace function public.request_catalog_works(p_items jsonb)
returns table (request_id uuid, request_status text)
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  v_user uuid := auth.uid();
  v_item jsonb;
  v_composer text;
  v_title text;
  v_key text;
  v_request public.catalog_requests;
begin
  if v_user is null then
    raise exception 'Sign in first.';
  end if;

  if jsonb_typeof(p_items) is distinct from 'array'
    or jsonb_array_length(p_items) not between 1 and 100 then
    raise exception 'Send between 1 and 100 works at a time.';
  end if;

  if (
    select count(*) from public.catalog_request_users
    where user_id = v_user and created_at > now() - interval '1 day'
  ) + jsonb_array_length(p_items) > 300 then
    raise exception 'Daily request limit reached. Try again tomorrow.';
  end if;

  for v_item in select value from jsonb_array_elements(p_items) loop
    v_composer := left(trim(coalesce(v_item ->> 'composer', '')), 120);
    v_title := left(trim(coalesce(v_item ->> 'title', '')), 200);

    if v_title = '' then
      raise exception 'Write the title of the work.';
    end if;

    v_key := trim(regexp_replace(lower(v_composer), '[^[:alnum:]]+', ' ', 'g'))
      || '|' || trim(regexp_replace(lower(v_title), '[^[:alnum:]]+', ' ', 'g'));

    insert into public.catalog_requests (match_key, composer_name, title)
    values (v_key, v_composer, v_title)
    on conflict (match_key) do nothing;

    select * into v_request from public.catalog_requests where match_key = v_key;

    insert into public.catalog_request_users as u (request_id, user_id)
    values (v_request.id, v_user)
    on conflict on constraint catalog_request_users_pkey
    do update set answer_seen = false;

    request_id := v_request.id;
    request_status := v_request.status;
    return next;
  end loop;
end;
$$;

-- What the bell shows: answers to my requests and, for the admin, how many
-- works are waiting.
create or replace function public.get_catalog_notices()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'is_admin', public.is_app_admin(),
    'open_count', case when public.is_app_admin()
      then (select count(*) from public.catalog_requests where status = 'open')
      else 0 end,
    'answers', coalesce((
      select jsonb_agg(answer order by answer ->> 'resolved_at' desc)
      from (
        select jsonb_build_object(
          'request_id', r.id,
          'status', r.status,
          'resolved_at', r.resolved_at,
          'requested_title', r.title,
          'work_id', w.id,
          'work_title', w.title,
          'composer_id', c.id,
          'composer_name', coalesce(c.complete_name, c.name, r.composer_name)
        ) as answer
        from public.catalog_request_users u
        join public.catalog_requests r on r.id = u.request_id
        left join public.works w on w.id = r.work_id
        left join public.composers c on c.id = w.composer_id
        where u.user_id = auth.uid() and r.status <> 'open' and not u.answer_seen
      ) answers
    ), '[]'::jsonb)
  );
$$;

create or replace function public.mark_catalog_answer_seen(p_request_id uuid)
returns void
language sql
security definer
set search_path = public
as $$
  update public.catalog_request_users
  set answer_seen = true
  where request_id = p_request_id and user_id = auth.uid();
$$;

create or replace function public.get_open_catalog_requests()
returns table (
  id uuid, composer_name text, title text, created_at timestamptz, user_count bigint
)
language plpgsql
stable
security definer
set search_path = public
as $$
#variable_conflict use_column
begin
  if not public.is_app_admin() then
    raise exception 'Only the creator of the app can do this.';
  end if;

  return query
  select r.id, r.composer_name, r.title, r.created_at,
    (select count(*) from public.catalog_request_users u where u.request_id = r.id)
  from public.catalog_requests r
  where r.status = 'open'
  order by lower(r.composer_name), lower(r.title);
end;
$$;

-- p_work: {composer_id} or {composer, role, epoch, birth, death}, and
-- {title, genre, year}. Without p_work the request is declined. Composers and
-- works already in the catalog are used as they are.
create or replace function public.resolve_catalog_request(p_request_id uuid, p_work jsonb default null)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_composer uuid := nullif(p_work ->> 'composer_id', '')::uuid;
  v_name text := trim(coalesce(p_work ->> 'composer', ''));
  v_title text := trim(coalesce(p_work ->> 'title', ''));
  v_work uuid;
begin
  if not public.is_app_admin() then
    raise exception 'Only the creator of the app can do this.';
  end if;

  if not exists (
    select 1 from public.catalog_requests where id = p_request_id and status = 'open'
  ) then
    raise exception 'This request already has an answer.';
  end if;

  if p_work is not null then
    if v_title = '' or (v_composer is null and v_name = '') then
      raise exception 'Write the composer and the title.';
    end if;

    if v_composer is null then
      select id into v_composer from public.composers
      where lower(v_name) in (lower(complete_name), lower(name))
      order by lower(complete_name) = lower(v_name) desc
      limit 1;
    end if;

    if v_composer is null then
      insert into public.composers (name, complete_name, role, epoch, birth, death)
      values (
        regexp_replace(v_name, '^.*\s', ''), v_name,
        coalesce(nullif(p_work ->> 'role', ''), 'composer'),
        nullif(p_work ->> 'epoch', ''),
        nullif(p_work ->> 'birth', '')::integer,
        nullif(p_work ->> 'death', '')::integer
      )
      returning id into v_composer;
    end if;

    select id into v_work from public.works
    where composer_id = v_composer and lower(trim(title)) = lower(v_title)
    limit 1;

    if v_work is null then
      insert into public.works (composer_id, title, genre, publication_year)
      values (
        v_composer, v_title,
        nullif(p_work ->> 'genre', ''), nullif(p_work ->> 'year', '')::integer
      )
      returning id into v_work;
    end if;
  end if;

  update public.catalog_requests
  set status = case when v_work is null then 'declined' else 'added' end,
      work_id = v_work,
      resolved_at = now()
  where id = p_request_id;

  return v_work;
end;
$$;

revoke execute on function public.touch_composers() from public, anon, authenticated;
revoke execute on function public.is_app_admin() from public, anon, authenticated;
revoke execute on function public.request_catalog_works(jsonb) from public, anon;
revoke execute on function public.get_catalog_notices() from public, anon;
revoke execute on function public.mark_catalog_answer_seen(uuid) from public, anon;
revoke execute on function public.get_open_catalog_requests() from public, anon;
revoke execute on function public.resolve_catalog_request(uuid, jsonb) from public, anon;

grant execute on function public.request_catalog_works(jsonb) to authenticated;
grant execute on function public.get_catalog_notices() to authenticated;
grant execute on function public.mark_catalog_answer_seen(uuid) to authenticated;
grant execute on function public.get_open_catalog_requests() to authenticated;
grant execute on function public.resolve_catalog_request(uuid, jsonb) to authenticated;

-- -------------------------------------------------------------- invitations

-- Friends also receive the new credits. The comment is still never shared.
create or replace function public.shareable_concert_details(p_heard jsonb)
returns jsonb
language sql
immutable
set search_path = public
as $$
  select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb)
  from jsonb_each(coalesce(p_heard, '{}'::jsonb)) e
  where e.key in (
      'date', 'place', 'orchestra', 'conductor', 'stageDirector', 'choreographer',
      'company', 'setDesigner', 'costumeDesigner', 'lightingDesigner', 'vocals'
    )
    and e.value not in ('""'::jsonb, '[]'::jsonb, 'null'::jsonb);
$$;
