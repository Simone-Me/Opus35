-- Loads or refreshes the whole OpenOpus catalog and the work dates from inside
-- the database, without any service key. Same result as "npm run seed".
-- Needs the "http" extension (available on Supabase). Safe to run again.
create extension if not exists http with schema extensions;

create or replace function pg_temp.fetch_json(p_url text)
returns jsonb
language plpgsql
as $$
declare
  v_response record;
begin
  perform set_config('http.timeout_msec', '30000', false);
  select status, content into v_response from extensions.http_get(p_url);
  if v_response.status <> 200 then
    raise exception 'HTTP % for %', v_response.status, p_url;
  end if;
  return v_response.content::jsonb;
end;
$$;

insert into public.composers (openopus_id, name, complete_name, epoch, birth, death, portrait_url)
select distinct on (c ->> 'id')
  (c ->> 'id')::integer, c ->> 'name', c ->> 'complete_name', c ->> 'epoch',
  left(c ->> 'birth', 4)::integer, left(c ->> 'death', 4)::integer, c ->> 'portrait'
from unnest(string_to_array('a b c d e f g h i j k l m n o p q r s t u v w x y z', ' ')) letter,
  lateral pg_temp.fetch_json('https://api.openopus.org/composer/list/name/' || letter || '.json') r,
  lateral jsonb_array_elements(case jsonb_typeof(r -> 'composers') when 'array' then r -> 'composers' else '[]' end) c
on conflict (openopus_id) do nothing;

-- Only for composers without works. If it times out, run it again: add
-- "limit 50" to the inner select to load a few composers at a time.
insert into public.works (composer_id, openopus_id, title, genre, popularity)
select c.id, (w ->> 'id')::integer, w ->> 'title', nullif(w ->> 'genre', ''), (w ->> 'popular')::integer
from (
  select id, openopus_id from public.composers c
  where not exists (select 1 from public.works where composer_id = c.id)
  order by openopus_id
) c,
  lateral pg_temp.fetch_json('https://api.openopus.org/work/list/composer/' || c.openopus_id || '/genre/all.json') r,
  lateral jsonb_array_elements(case jsonb_typeof(r -> 'works') when 'array' then r -> 'works' else '[]' end) w
where w ->> 'title' <> ''
on conflict (openopus_id) do nothing;

-- Dates checked by scripts/build-work-dates.mjs.
update public.works w
set publication_year = d.value::integer
from jsonb_each_text(pg_temp.fetch_json(
  'https://raw.githubusercontent.com/Simone-Me/Opus35/main/data/work-dates.json'
)) d
where w.openopus_id = d.key::integer
  and w.publication_year is distinct from d.value::integer;

-- The first seed read catalogue numbers as years (e.g. "BWV.1052" -> 1052).
update public.works w
set publication_year = null
from public.composers c
where c.id = w.composer_id
  and (
    w.publication_year < c.birth + 5
    or w.publication_year > coalesce(c.death, extract(year from now())::integer)
  );
