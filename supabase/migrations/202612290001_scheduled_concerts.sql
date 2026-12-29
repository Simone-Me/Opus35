-- Accepting an invitation to a future concert saves it as scheduled.
-- Safe to run more than once.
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
