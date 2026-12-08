begin;

create table if not exists wis_schedule_private.producers (
  show_name text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  primary key(show_name,user_id)
);
create table if not exists wis_schedule_private.day_events (
  id uuid primary key default gen_random_uuid(),
  show_name text not null,
  event_date date not null,
  label text not null check (label in ('全集ストレッチ','バミリ','完パケ','Finale')),
  start_time time not null,
  end_time time not null,
  place text not null,
  unique(show_name,event_date,label,start_time,end_time,place),
  check ((label='完パケ' and start_time=end_time) or (label<>'完パケ' and start_time<end_time))
);
alter table wis_schedule_private.producers enable row level security;
alter table wis_schedule_private.day_events enable row level security;
revoke all on wis_schedule_private.producers, wis_schedule_private.day_events from public, anon, authenticated;

create or replace function public.wis_day_schedule(date_arg date default null)
returns jsonb language sql stable security definer set search_path='' as $$
  with visible_shows as (
    select g.show_name from public.wis_genre_members m
    join public.wis_genres g on g.id=m.genre_id where m.user_id=auth.uid()
    union select p.show_name from wis_schedule_private.producers p where p.user_id=auth.uid()
  ), slots as (
    select p.id, g.show_name, g.genre_name, p.start_time, p.end_time, p.place, p.slot_kind, null::text as event_label
    from public.wis_practices p
    join public.wis_genres g on g.id=p.genre_id
    join visible_shows s on s.show_name=g.show_name
    where p.practice_date=coalesce(date_arg,pg_catalog.timezone('Asia/Tokyo', now())::date)
    union all
    select e.id,e.show_name,e.label,e.start_time,e.end_time,e.place,'event',e.label
    from wis_schedule_private.day_events e join visible_shows s on s.show_name=e.show_name
    where e.event_date=coalesce(date_arg,pg_catalog.timezone('Asia/Tokyo', now())::date)
  )
  select coalesce(jsonb_agg(to_jsonb(slots) order by show_name,start_time,end_time,id),'[]'::jsonb) from slots;
$$;

create or replace function public.wis_production_genres()
returns jsonb language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(to_jsonb(g) order by g.show_name,g.genre_name),'[]'::jsonb)
  from (select id,show_name,genre_name from public.wis_genres
        where show_name in (select show_name from wis_schedule_private.producers where user_id=auth.uid())) g;
$$;

create or replace function public.wis_register_day_schedule(show_arg text,date_arg date,rows_arg jsonb)
returns integer language plpgsql security definer set search_path='' as $$
declare
  row_value record;
  count_added integer := 0;
  affected integer;
begin
  perform pg_advisory_xact_lock(234871,1);
  if not exists (select 1 from wis_schedule_private.producers where show_name=show_arg and user_id=auth.uid() for share)
  then raise exception 'この公演の制作権限が必要です。'; end if;
  if date_arg is null or jsonb_typeof(rows_arg) is distinct from 'array'
  then raise exception '日付と行を確認してください。'; end if;
  if jsonb_array_length(rows_arg) not between 1 and 100
  then raise exception '行数は1〜100行です。'; end if;
  for row_value in
    select * from jsonb_to_recordset(rows_arg)
      as x(start_time time,end_time time,front_id uuid,back_id uuid,front_place text,back_place text,label text,split boolean)
  loop
    if row_value.start_time is null or row_value.end_time is null
      or (case when row_value.label='完パケ' then row_value.start_time<>row_value.end_time
               else row_value.start_time>=row_value.end_time end)
    then raise exception '各行の時刻を確認してください。'; end if;

    if row_value.label is not null then
      insert into wis_schedule_private.day_events(show_name,event_date,label,start_time,end_time,place)
      values(show_arg,date_arg,row_value.label,row_value.start_time,row_value.end_time,coalesce(btrim(row_value.front_place),''))
      on conflict do nothing;
    else
      if row_value.front_id is null or row_value.back_id=row_value.front_id
        or (row_value.split is distinct from true and row_value.back_id is not null)
        or exists (
          select 1 from (values (row_value.front_id,row_value.front_place),(row_value.back_id,row_value.back_place)) x(id,place)
          where id is not null and (
            coalesce(btrim(place),'')='' or
            not exists(select 1 from public.wis_genres g where g.id=x.id and g.show_name=show_arg)
          )
        )
      then raise exception '各行のジャンルと場所を確認してください。'; end if;
      insert into public.wis_practices(genre_id,practice_date,start_time,end_time,place,slot_kind)
      select x.id,date_arg,row_value.start_time,row_value.end_time,btrim(x.place),x.kind
      from (values (row_value.front_id,row_value.front_place,case when row_value.split then 'front' else 'normal' end),
                   (row_value.back_id,row_value.back_place,'back')) x(id,place,kind)
      where x.id is not null and not exists (
        select 1 from public.wis_practices p
        where p.genre_id=x.id and p.practice_date=date_arg and p.start_time=row_value.start_time
          and p.end_time=row_value.end_time and p.place=btrim(x.place) and p.slot_kind=x.kind
      );
    end if;
    get diagnostics affected = row_count;
    count_added := count_added + affected;
  end loop;
  return count_added;
end $$;

revoke all on function public.wis_day_schedule(date), public.wis_production_genres(), public.wis_register_day_schedule(text,date,jsonb) from public, anon;
grant execute on function public.wis_day_schedule(date), public.wis_production_genres(), public.wis_register_day_schedule(text,date,jsonb) to authenticated;
commit;
