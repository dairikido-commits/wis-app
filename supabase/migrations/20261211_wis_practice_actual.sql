begin;

create table if not exists wis_schedule_private.practice_checkins (
  practice_id uuid not null references public.wis_practices(id) on delete cascade,
  genre_id uuid not null,
  member_id uuid not null,
  primary key (practice_id, member_id),
  foreign key (genre_id, member_id)
    references public.wis_genre_members(genre_id, user_id) on delete cascade
);
alter table wis_schedule_private.practice_checkins enable row level security;
revoke all on wis_schedule_private.practice_checkins from public, anon, authenticated;

alter table wis_schedule_private.practice_checkins
  add column if not exists actual_status text not null default '出席'
  check (actual_status in ('出席','早退','遅刻','欠席'));

create or replace function public.wis_roster_with_checkins(practice_arg uuid)
returns jsonb language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(row_data || jsonb_build_object('checked', c.member_id is not null, 'actual_status', c.actual_status)), '[]'::jsonb)
  from jsonb_array_elements(public.wis_roster_v2(practice_arg)) as roster(row_data)
  left join wis_schedule_private.practice_checkins c
    on c.practice_id=practice_arg and c.member_id=(row_data->>'user_id')::uuid;
$$;

create or replace function public.wis_set_practice_checkin(practice_arg uuid, member_arg uuid, checked_arg boolean)
returns void language plpgsql security definer set search_path='' as $$
declare
  genre uuid;
begin
  perform pg_advisory_xact_lock(234871,1);
  select genre_id into strict genre from public.wis_practices where id=practice_arg for share;
  perform wis_schedule_private.require_creator(genre);
  if checked_arg is null or not exists (
    select 1 from public.wis_genre_members where genre_id=genre and user_id=member_arg
  ) then
    raise exception '対象のメンバーが見つかりません。';
  end if;
  if checked_arg then
    insert into wis_schedule_private.practice_checkins(practice_id,genre_id,member_id)
    values (practice_arg,genre,member_arg) on conflict (practice_id,member_id) do nothing;
  else
    delete from wis_schedule_private.practice_checkins
    where practice_id=practice_arg and member_id=member_arg;
  end if;
end $$;

create or replace function public.wis_set_practice_actual(practice_arg uuid, member_arg uuid, actual_arg text)
returns void language plpgsql security definer set search_path='' as $$
declare
  genre uuid;
begin
  perform pg_advisory_xact_lock(234871,1);
  select genre_id into strict genre from public.wis_practices where id=practice_arg for share;
  perform wis_schedule_private.require_creator(genre);
  if actual_arg is null or actual_arg not in ('出席','早退','遅刻','欠席') then
    raise exception '実際の出欠を選んでください。';
  end if;
  if not exists (
    select 1 from public.wis_genre_members where genre_id=genre and user_id=member_arg
  ) then
    raise exception '対象のメンバーが見つかりません。';
  end if;
  insert into wis_schedule_private.practice_checkins(practice_id,genre_id,member_id,actual_status)
  values (practice_arg,genre,member_arg,actual_arg)
  on conflict (practice_id,member_id) do update set actual_status=excluded.actual_status;
end $$;

revoke all on function public.wis_set_practice_actual(uuid,uuid,text) from public, anon;
grant execute on function public.wis_set_practice_actual(uuid,uuid,text) to authenticated;
revoke all on function public.wis_roster_with_checkins(uuid), public.wis_set_practice_checkin(uuid,uuid,boolean) from public, anon;
grant execute on function public.wis_roster_with_checkins(uuid), public.wis_set_practice_checkin(uuid,uuid,boolean) to authenticated;
commit;
