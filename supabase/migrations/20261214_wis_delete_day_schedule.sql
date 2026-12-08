begin;

create or replace function public.wis_remove_day_schedule(show_arg text, date_arg date, confirm_arg text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  practice_ids uuid[];
  event_ids uuid[];
  practice_rows jsonb;
  event_rows jsonb;
  answer_count integer;
  checkin_count integer := 0;
  snapshot text;
  summary jsonb;
begin
  perform pg_advisory_xact_lock(234871,1);
  if not exists (
    select 1 from wis_schedule_private.producers
    where show_name=show_arg and user_id=auth.uid() for share
  ) then raise exception 'この公演の制作権限が必要です。'; end if;
  if date_arg is null then raise exception '日付を指定してください。'; end if;

  select coalesce(array_agg(p.id order by p.id),'{}'), coalesce(jsonb_agg(to_jsonb(p) order by p.id),'[]'::jsonb)
  into practice_ids,practice_rows
  from public.wis_practices p join public.wis_genres g on g.id=p.genre_id
  where g.show_name=show_arg and p.practice_date=date_arg;

  select coalesce(array_agg(e.id order by e.id),'{}'), coalesce(jsonb_agg(to_jsonb(e) order by e.id),'[]'::jsonb)
  into event_ids,event_rows
  from wis_schedule_private.day_events e where e.show_name=show_arg and e.event_date=date_arg;

  select count(*) into answer_count from public.wis_attendance where practice_id=any(practice_ids);
  if pg_catalog.to_regclass('wis_schedule_private.practice_checkins') is not null then
    execute 'select count(*) from wis_schedule_private.practice_checkins where practice_id=any($1)'
      into checkin_count using practice_ids;
  end if;

  snapshot := md5(jsonb_build_array(show_arg,date_arg,practice_rows,event_rows,answer_count,checkin_count)::text);
  summary := jsonb_build_object('practices',cardinality(practice_ids),'events',cardinality(event_ids),
    'answers',answer_count,'checkins',checkin_count,'token',snapshot);
  if confirm_arg is null then return summary; end if;
  if confirm_arg<>snapshot then raise exception '確認後に予定または出欠件数が変わりました。もう一度、削除内容を確認してください。'; end if;

  delete from public.wis_attendance where practice_id=any(practice_ids);
  delete from public.wis_practices where id=any(practice_ids);
  delete from wis_schedule_private.day_events where id=any(event_ids);
  return summary;
end $$;

revoke all on function public.wis_remove_day_schedule(text,date,text) from public, anon;
grant execute on function public.wis_remove_day_schedule(text,date,text) to authenticated;
commit;
