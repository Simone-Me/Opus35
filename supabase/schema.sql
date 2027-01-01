create extension if not exists pgcrypto;

create table if not exists public.composers (
  id uuid primary key default gen_random_uuid(),
  openopus_id integer unique,
  name text not null,
  complete_name text,
  role text not null default 'composer',
  epoch text,
  birth integer,
  death integer,
  bio text,
  wikipedia_url text,
  portrait_url text,
  works_updated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint composers_role_allowed check (role in ('composer', 'choreographer'))
);

create table if not exists public.works (
  id uuid primary key default gen_random_uuid(),
  composer_id uuid not null references public.composers(id) on delete cascade,
  openopus_id integer unique,
  title text not null,
  genre text,
  publication_year integer,
  popularity integer,
  created_at timestamptz not null default now()
);

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  username text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_username_format check (username ~ '^[a-z0-9_]{3,20}$')
);

create table if not exists public.user_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  work_id uuid not null references public.works(id) on delete cascade,
  categories text[] not null default '{}',
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, work_id),
  constraint categories_allowed_values check (
    categories <@ array['heard', 'favorite', 'bought', 'alert']::text[]
  )
);

create table if not exists public.profile_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  note text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profile_notes_note_length check (char_length(note) between 1 and 500)
);

create table if not exists public.composer_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  composer_id uuid not null references public.composers(id) on delete cascade,
  note text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint composer_notes_note_length check (char_length(note) between 1 and 500),
  constraint composer_notes_user_composer_key unique (user_id, composer_id)
);

create table if not exists public.daily_recommendations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  work_id uuid not null references public.works(id) on delete cascade,
  recommendation_date date not null,
  created_at timestamptz not null default now(),
  constraint daily_recommendations_user_day_key unique (user_id, recommendation_date)
);

create index if not exists idx_works_composer_id on public.works(composer_id);
create index if not exists idx_works_title_tsv on public.works using gin (to_tsvector('simple', title));
create index if not exists idx_user_logs_user_id on public.user_logs(user_id);
create index if not exists idx_user_logs_work_id on public.user_logs(work_id);
create index if not exists idx_user_logs_categories on public.user_logs using gin (categories);
create index if not exists idx_profile_notes_user_id on public.profile_notes(user_id);
create index if not exists idx_composer_notes_user_id on public.composer_notes(user_id);
create index if not exists idx_composer_notes_composer_id on public.composer_notes(composer_id);
create index if not exists idx_daily_recommendations_user_date on public.daily_recommendations(user_id, recommendation_date desc);
create index if not exists idx_daily_recommendations_user_work_date on public.daily_recommendations(user_id, work_id, recommendation_date desc);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger set_profiles_updated_at
before update on public.profiles
for each row
execute procedure public.set_updated_at();

create trigger set_user_logs_updated_at
before update on public.user_logs
for each row
execute procedure public.set_updated_at();

create trigger set_profile_notes_updated_at
before update on public.profile_notes
for each row
execute procedure public.set_updated_at();

create trigger set_composer_notes_updated_at
before update on public.composer_notes
for each row
execute procedure public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_username text := lower(trim(new.raw_user_meta_data ->> 'username'));
begin
  if v_username !~ '^[a-z0-9_]{3,20}$' then
    v_username := null;
  end if;

  begin
    insert into public.profiles (id, display_name, username)
    values (new.id, split_part(new.email, '@', 1), v_username)
    on conflict (id) do nothing;
  exception when unique_violation then
    insert into public.profiles (id, display_name)
    values (new.id, split_part(new.email, '@', 1))
    on conflict (id) do nothing;
  end;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row
execute procedure public.handle_new_user();

alter table public.composers enable row level security;
alter table public.works enable row level security;
alter table public.profiles enable row level security;
alter table public.user_logs enable row level security;
alter table public.profile_notes enable row level security;
alter table public.composer_notes enable row level security;
alter table public.daily_recommendations enable row level security;

create policy "Public can read composers"
on public.composers
for select
to anon, authenticated
using (true);

create policy "Public can read works"
on public.works
for select
to anon, authenticated
using (true);

create policy "Users can read own profile"
on public.profiles
for select
to authenticated
using (auth.uid() = id);

create policy "Users can insert own profile"
on public.profiles
for insert
to authenticated
with check (auth.uid() = id);

create policy "Users can update own profile"
on public.profiles
for update
to authenticated
using (auth.uid() = id)
with check (auth.uid() = id);

create policy "Users can read own logs"
on public.user_logs
for select
to authenticated
using (auth.uid() = user_id);

create policy "Users can insert own logs"
on public.user_logs
for insert
to authenticated
with check (auth.uid() = user_id);

create policy "Users can update own logs"
on public.user_logs
for update
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

create policy "Users can delete own logs"
on public.user_logs
for delete
to authenticated
using (auth.uid() = user_id);

create policy "Users can read own notes"
on public.profile_notes
for select
to authenticated
using (auth.uid() = user_id);

create policy "Users can insert own notes"
on public.profile_notes
for insert
to authenticated
with check (auth.uid() = user_id);

create policy "Users can update own notes"
on public.profile_notes
for update
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

create policy "Users can delete own notes"
on public.profile_notes
for delete
to authenticated
using (auth.uid() = user_id);

create policy "Users can read own composer notes"
on public.composer_notes
for select
to authenticated
using (auth.uid() = user_id);

create policy "Users can insert own composer notes"
on public.composer_notes
for insert
to authenticated
with check (auth.uid() = user_id);

create policy "Users can update own composer notes"
on public.composer_notes
for update
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

create policy "Users can delete own composer notes"
on public.composer_notes
for delete
to authenticated
using (auth.uid() = user_id);

create policy "Users can read own recommendations"
on public.daily_recommendations
for select
to authenticated
using (auth.uid() = user_id);

create policy "Users can insert own recommendations"
on public.daily_recommendations
for insert
to authenticated
with check (auth.uid() = user_id);

create policy "Users can delete own recommendations"
on public.daily_recommendations
for delete
to authenticated
using (auth.uid() = user_id);

-- -------------------------------------------------------------- invitations

-- Profiles stay readable by their owner only. Everything social goes through
-- the functions below, which expose usernames and never emails or names.
create table if not exists public.concert_invitations (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references auth.users(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  work_id uuid not null references public.works(id) on delete cascade,
  concert_date date not null,
  details jsonb not null default '{}'::jsonb,
  status text not null default 'pending',
  answer_seen boolean not null default false,
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  constraint concert_invitations_status check (status in ('pending', 'accepted', 'declined')),
  constraint concert_invitations_not_self check (sender_id <> recipient_id)
);

-- One invitation per pair of people and concert, whoever sent it.
create unique index if not exists idx_concert_invitations_pair
on public.concert_invitations (
  least(sender_id, recipient_id), greatest(sender_id, recipient_id), work_id, concert_date
);
create index if not exists idx_concert_invitations_sender on public.concert_invitations(sender_id);
create index if not exists idx_concert_invitations_recipient on public.concert_invitations(recipient_id);

-- No policies on purpose: clients can only use the functions below.
alter table public.concert_invitations enable row level security;

-- Concert facts that may be shared. The personal comment is never included.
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

-- details.heard is a list of concerts. Older entries hold a single object.
create or replace function public.concert_list(p_details jsonb)
returns jsonb
language sql
immutable
set search_path = public
as $$
  select case jsonb_typeof(p_details -> 'heard')
    when 'array' then p_details -> 'heard'
    when 'object' then jsonb_build_array(p_details -> 'heard')
    else '[]'::jsonb
  end;
$$;

create or replace function public.concert_on(p_details jsonb, p_date text)
returns jsonb
language sql
immutable
set search_path = public
as $$
  select c
  from jsonb_array_elements(public.concert_list(p_details)) c
  where c ->> 'date' = p_date
  limit 1;
$$;

create or replace function public.is_username_available(p_username text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select not exists (
    select 1 from public.profiles
    where username = lower(trim(p_username))
      and id is distinct from auth.uid()
  );
$$;

create or replace function public.search_users(p_query text)
returns table (id uuid, username text)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_query text := ltrim(lower(trim(p_query)), '@');
begin
  if auth.uid() is null or v_query is null or length(v_query) < 2 then
    return;
  end if;

  return query
  select p.id, p.username
  from public.profiles p
  where starts_with(p.username, v_query)
    and p.id <> auth.uid()
  order by p.username
  limit 10;
end;
$$;

create or replace function public.invite_to_concert(
  p_work_id uuid,
  p_recipient_id uuid,
  p_concert_date date
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_heard jsonb;
  v_existing public.concert_invitations;
  v_id uuid;
begin
  if v_user is null then
    raise exception 'Sign in first.';
  end if;

  if p_recipient_id = v_user then
    raise exception 'You cannot invite yourself.';
  end if;

  if not exists (select 1 from public.profiles where id = v_user and username is not null) then
    raise exception 'Choose a username before inviting someone.';
  end if;

  if not exists (select 1 from public.profiles where id = p_recipient_id and username is not null) then
    raise exception 'This user was not found.';
  end if;

  select public.concert_on(details, to_char(p_concert_date, 'YYYY-MM-DD')) into v_heard
  from public.user_logs
  where user_id = v_user and work_id = p_work_id and 'heard' = any(categories);

  if v_heard is null then
    raise exception 'Add this concert, with its date, to your journal first.';
  end if;

  if (
    select count(*) from public.concert_invitations
    where sender_id = v_user and created_at > now() - interval '1 day'
  ) >= 50 then
    raise exception 'Daily invitation limit reached. Try again tomorrow.';
  end if;

  select * into v_existing
  from public.concert_invitations
  where least(sender_id, recipient_id) = least(v_user, p_recipient_id)
    and greatest(sender_id, recipient_id) = greatest(v_user, p_recipient_id)
    and work_id = p_work_id
    and concert_date = p_concert_date
  for update;

  if found then
    if v_existing.status = 'accepted' then
      raise exception 'You already share this concert.';
    elsif v_existing.status = 'pending' and v_existing.recipient_id = v_user then
      raise exception 'This user already invited you: check your notifications.';
    elsif v_existing.sender_id = v_user then
      raise exception 'You already invited this user to this concert.';
    end if;

    -- The caller declined earlier and now changed their mind.
    delete from public.concert_invitations where id = v_existing.id;
  end if;

  insert into public.concert_invitations (sender_id, recipient_id, work_id, concert_date, details)
  values (v_user, p_recipient_id, p_work_id, p_concert_date, public.shareable_concert_details(v_heard))
  returning id into v_id;

  return v_id;
end;
$$;

create or replace function public.get_my_invitations()
returns table (
  id uuid,
  direction text,
  status text,
  answer_seen boolean,
  work_id uuid,
  work_title text,
  composer_name text,
  concert_date date,
  details jsonb,
  other_user_id uuid,
  other_username text,
  created_at timestamptz,
  responded_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select
    i.id,
    case when i.sender_id = auth.uid() then 'sent' else 'received' end,
    i.status,
    i.answer_seen,
    i.work_id,
    w.title,
    coalesce(c.complete_name, c.name),
    i.concert_date,
    i.details,
    p.id,
    p.username,
    i.created_at,
    i.responded_at
  from public.concert_invitations i
  join public.works w on w.id = i.work_id
  join public.composers c on c.id = w.composer_id
  join public.profiles p
    on p.id = case when i.sender_id = auth.uid() then i.recipient_id else i.sender_id end
  where auth.uid() in (i.sender_id, i.recipient_id)
  order by i.created_at desc;
$$;

create or replace function public.respond_to_invitation(p_invitation_id uuid, p_accept boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_invitation public.concert_invitations;
  v_log public.user_logs;
  v_date text;
  v_concerts jsonb;
begin
  select * into v_invitation
  from public.concert_invitations
  where id = p_invitation_id and recipient_id = v_user and status = 'pending'
  for update;

  if not found then
    raise exception 'This invitation is no longer available.';
  end if;

  if p_accept then
    v_date := to_char(v_invitation.concert_date, 'YYYY-MM-DD');

    insert into public.user_logs (user_id, work_id)
    values (v_user, v_invitation.work_id)
    on conflict (user_id, work_id) do nothing;

    select * into v_log
    from public.user_logs
    where user_id = v_user and work_id = v_invitation.work_id
    for update;

    if public.concert_on(v_log.details, v_date) is null then
      v_concerts := public.concert_list(v_log.details)
        || jsonb_build_array(
          v_invitation.details
          || jsonb_build_object('id', gen_random_uuid())
          -- Not yet taken place: the app asks to confirm it the day after.
          || case when v_invitation.concert_date > current_date
               then '{"scheduled": true}'::jsonb else '{}'::jsonb end
        );
    else
      -- Already logged: keep what the user wrote, fill in what is missing.
      select jsonb_agg(
        case when c ->> 'date' = v_date
          then c || v_invitation.details || public.shareable_concert_details(c)
          else c
        end order by position
      )
      into v_concerts
      from jsonb_array_elements(public.concert_list(v_log.details)) with ordinality as t(c, position);
    end if;

    update public.user_logs
    set categories = case
          when 'heard' = any(categories) then categories
          else array_append(categories, 'heard')
        end,
        details = details || jsonb_build_object('heard', v_concerts)
    where id = v_log.id;
  end if;

  update public.concert_invitations
  set status = case when p_accept then 'accepted' else 'declined' end,
      responded_at = now()
  where id = v_invitation.id;
end;
$$;

create or replace function public.mark_invitation_answers_seen()
returns void
language sql
security definer
set search_path = public
as $$
  update public.concert_invitations
  set answer_seen = true
  where sender_id = auth.uid() and status <> 'pending' and not answer_seen;
$$;

-- Sender: cancel a pending invitation. Either side: undo an accepted link.
-- Declined ones stay, so the same concert cannot be proposed again and again.
create or replace function public.remove_invitation(p_invitation_id uuid)
returns void
language sql
security definer
set search_path = public
as $$
  delete from public.concert_invitations
  where id = p_invitation_id
    and (
      (status = 'pending' and sender_id = auth.uid())
      or (status = 'accepted' and auth.uid() in (sender_id, recipient_id))
    );
$$;

-- Keep pending invitations in line with the sender's journal: refresh them
-- when details change, drop them when the concert is removed or re-dated.
create or replace function public.sync_pending_invitations()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_details jsonb := '{}'::jsonb;
begin
  if tg_op = 'UPDATE' and 'heard' = any(new.categories) then
    v_details := new.details;
  end if;

  delete from public.concert_invitations
  where sender_id = old.user_id and work_id = old.work_id and status = 'pending'
    and public.concert_on(v_details, to_char(concert_date, 'YYYY-MM-DD')) is null;

  update public.concert_invitations
  set details = public.shareable_concert_details(
    public.concert_on(v_details, to_char(concert_date, 'YYYY-MM-DD'))
  )
  where sender_id = old.user_id and work_id = old.work_id and status = 'pending';

  return null;
end;
$$;

drop trigger if exists sync_pending_invitations on public.user_logs;
create trigger sync_pending_invitations
after update or delete on public.user_logs
for each row
execute procedure public.sync_pending_invitations();

-- Supabase lets anon call new functions by default: allow only what is needed.
revoke execute on function public.shareable_concert_details(jsonb) from public, anon, authenticated;
revoke execute on function public.concert_list(jsonb) from public, anon, authenticated;
revoke execute on function public.concert_on(jsonb, text) from public, anon, authenticated;
revoke execute on function public.sync_pending_invitations() from public, anon, authenticated;
revoke execute on function public.search_users(text) from public, anon;
revoke execute on function public.invite_to_concert(uuid, uuid, date) from public, anon;
revoke execute on function public.get_my_invitations() from public, anon;
revoke execute on function public.respond_to_invitation(uuid, boolean) from public, anon;
revoke execute on function public.mark_invitation_answers_seen() from public, anon;
revoke execute on function public.remove_invitation(uuid) from public, anon;

grant execute on function public.is_username_available(text) to anon, authenticated;
grant execute on function public.search_users(text) to authenticated;
grant execute on function public.invite_to_concert(uuid, uuid, date) to authenticated;
grant execute on function public.get_my_invitations() to authenticated;
grant execute on function public.respond_to_invitation(uuid, boolean) to authenticated;
grant execute on function public.mark_invitation_answers_seen() to authenticated;
grant execute on function public.remove_invitation(uuid) to authenticated;

-- ------------------------------------------------------- catalog updates

-- Devices keep a copy of the works: this tells them when it is out of date.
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
