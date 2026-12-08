begin;

create or replace function public.wis_day_schedule(date_arg date default null)
returns jsonb language sql stable security definer set search_path='' as $$
  with visible_shows as (
    select g.show_name from public.wis_genre_members m
    join public.wis_genres g on g.id=m.genre_id where m.user_id=auth.uid()
    union select p.show_name from wis_schedule_private.producers p where p.user_id=auth.uid()
  ), slots as (
    select p.id, g.show_name, g.genre_name, p.start_time, p.end_time, p.place, p.slot_kind, null::text as event_label, p.genre_id
    from public.wis_practices p
    join public.wis_genres g on g.id=p.genre_id
    join visible_shows s on s.show_name=g.show_name
    where p.practice_date=coalesce(date_arg,pg_catalog.timezone('Asia/Tokyo', now())::date)
    union all
    select e.id,e.show_name,e.label,e.start_time,e.end_time,e.place,'event',e.label,null::uuid
    from wis_schedule_private.day_events e join visible_shows s on s.show_name=e.show_name
    where e.event_date=coalesce(date_arg,pg_catalog.timezone('Asia/Tokyo', now())::date)
  )
  select coalesce(jsonb_agg(to_jsonb(slots) order by show_name,start_time,end_time,id),'[]'::jsonb) from slots;
$$;

create or replace function public.wis_edit_day_entry(
  entry_arg uuid, event_arg boolean, date_arg date, start_arg time, end_arg time,
  place_arg text, genre_arg uuid, kind_arg text
)
returns void language plpgsql security definer set search_path='' as $$
declare
  target_show text;
  old_genre uuid;
  event_label text;
  old_duration interval;
  place_value text := btrim(coalesce(place_arg,''));
  has_checkins boolean := false;
begin
  perform pg_advisory_xact_lock(234871,1);
  if event_arg then
    select show_name,label,end_time-start_time into target_show,event_label,old_duration from wis_schedule_private.day_events where id=entry_arg for update;
  else
    select g.show_name,p.genre_id into target_show,old_genre
    from public.wis_practices p join public.wis_genres g on p.genre_id=g.id
    where p.id=entry_arg for update of p;
  end if;

  if not exists (
    select 1 from wis_schedule_private.producers
    where show_name=target_show and user_id=auth.uid() for share
  ) then raise exception 'この公演の制作権限が必要です。'; end if;

  if date_arg is null or start_arg is null or end_arg is null or event_arg is null
     or (case when event_arg and event_label='完パケ' then start_arg<>end_arg else start_arg>=end_arg end)
  then raise exception '日付と時刻を確認してください。'; end if;

  if event_arg then
    if event_label='Finale' and end_arg-start_arg<>old_duration
    then raise exception 'Finaleの長さは登録時の1コマ分です。'; end if;
    if exists (
      select 1 from wis_schedule_private.day_events
      where id<>entry_arg and show_name=target_show and event_date=date_arg
        and label=event_label and start_time=start_arg and end_time=end_arg
        and place=(case when event_label='完パケ' then '' else place_value end)
    ) then raise exception '同じ予定がすでに登録されています。'; end if;
    update wis_schedule_private.day_events
      set event_date=date_arg,start_time=start_arg,end_time=end_arg,
          place=case when event_label='完パケ' then '' else place_value end
      where id=entry_arg;
    return;
  end if;

  if place_value='' or kind_arg is null or kind_arg not in ('normal','front','back')
     or not exists (select 1 from public.wis_genres where id=genre_arg and show_name=target_show)
  then raise exception 'ジャンル・区分・場所を確認してください。'; end if;

  if genre_arg<>old_genre then
    if pg_catalog.to_regclass('wis_schedule_private.practice_checkins') is not null then
      execute 'select exists (select 1 from wis_schedule_private.practice_checkins where practice_id=$1)'
        into has_checkins using entry_arg;
    end if;
    if has_checkins or exists(select 1 from public.wis_attendance where practice_id=entry_arg) then
      raise exception '出欠回答または来場記録があるため、ジャンルは変更できません。';
    end if;
  end if;
  if exists (
    select 1 from public.wis_practices
    where id<>entry_arg and genre_id=genre_arg and practice_date=date_arg and start_time=start_arg
      and end_time=end_arg and place=place_value and slot_kind=kind_arg
  ) then raise exception '同じコマがすでに登録されています。'; end if;

  update public.wis_practices
    set genre_id=genre_arg,practice_date=date_arg,start_time=start_arg,end_time=end_arg,place=place_value,slot_kind=kind_arg
    where id=entry_arg;
end $$;

revoke all on function public.wis_edit_day_entry(uuid,boolean,date,time,time,text,uuid,text) from public, anon;
grant execute on function public.wis_edit_day_entry(uuid,boolean,date,time,time,text,uuid,text) to authenticated;
commit;
