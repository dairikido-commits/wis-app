begin;

create schema if not exists wis_schedule_private;
revoke all on schema wis_schedule_private from public, anon, authenticated;

alter table public.wis_practices add column if not exists slot_kind text not null
  default 'normal' check (slot_kind in ('normal','front','back'));
create index if not exists wis_schedule_day on public.wis_practices(practice_date,genre_id);

-- A manual answer is retained underneath an automatic absence. The rule is evaluated
-- from committed rows so edits, withdrawals and rescheduling take effect together.
create or replace view wis_schedule_private.conflicts as
select fm.user_id, f.id as front_id, b.id as back_id, fg.genre_name as front_name
from public.wis_practices f
join public.wis_genres fg on fg.id=f.genre_id
join public.wis_genre_members fm on fm.genre_id=f.genre_id
join public.wis_practices b on b.practice_date=f.practice_date
  and b.genre_id<>f.genre_id and b.start_time<f.end_time and f.start_time<b.end_time
join public.wis_genres bg on bg.id=b.genre_id and bg.show_name=fg.show_name
join public.wis_genre_members bm on bm.genre_id=b.genre_id and bm.user_id=fm.user_id
where f.slot_kind='front' and b.slot_kind='back';

create or replace view wis_schedule_private.answers as
select p.id as practice_id, m.user_id,
  case when blocked.names is not null then '欠席' else a.status::text end as status,
  case when blocked.names is not null then '表コマかぶりのため欠席' else a.reason end as reason,
  blocked.names as auto_fronts
from public.wis_genre_members m join public.wis_practices p on p.genre_id=m.genre_id
left join public.wis_attendance a on a.practice_id=p.id and a.user_id=m.user_id
left join lateral (
  select string_agg(distinct c.front_name, '・' order by c.front_name) names
  from wis_schedule_private.conflicts c
  join public.wis_attendance fa on fa.practice_id=c.front_id and fa.user_id=c.user_id
  where c.back_id=p.id and c.user_id=m.user_id and fa.status in ('出席','遅刻','早退')
) blocked on true;

create or replace function public.wis_show_schedule_v2(show_arg text) returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(to_jsonb(t) order by practice_date,start_time,id),'[]'::jsonb)
 from (select p.id,p.genre_id,g.genre_name,m.role,p.practice_date,p.start_time,p.end_time,
 p.place,p.slot_kind,a.status,a.reason,a.auto_fronts
 from public.wis_practices p join public.wis_genres g on g.id=p.genre_id
 join public.wis_genre_members m on m.genre_id=g.id and m.user_id=auth.uid()
 join wis_schedule_private.answers a on a.practice_id=p.id and a.user_id=m.user_id
 where g.show_name=show_arg) t;
$$;

create or replace function wis_schedule_private.require_creator(g uuid) returns void
language plpgsql set search_path='' as $$
begin
 if not exists(select 1 from public.wis_genre_members m where m.genre_id=g and m.user_id=auth.uid() and m.role='creator')
 then raise exception 'このジャンルの創作者権限が必要です。'; end if;
end $$;

create or replace function public.wis_roster_v2(practice_arg uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare g uuid;
begin
 select genre_id into g from public.wis_practices where id=practice_arg;
 perform wis_schedule_private.require_creator(g);
 return (select coalesce(jsonb_agg(to_jsonb(t) order by display_name,user_id),'[]'::jsonb)
 from (select m.user_id,m.display_name,m.role as member_role,a.status,a.reason
 from public.wis_genre_members m join wis_schedule_private.answers a on a.practice_id=practice_arg and a.user_id=m.user_id
 where m.genre_id=g) t);
end $$;

create or replace function public.wis_answer_v2(practice_arg uuid, status_arg text, reason_arg text,
 paired_ids uuid[] default '{}') returns void
language plpgsql security definer set search_path='' as $$
declare p public.wis_practices; u uuid:=auth.uid(); r text:=btrim(coalesce(reason_arg,'')); expected uuid[];
begin
 perform pg_advisory_xact_lock(234871,1);
 select * into strict p from public.wis_practices where id=practice_arg for share;
 if not exists(select 1 from public.wis_genre_members where genre_id=p.genre_id and user_id=u)
 then raise exception 'このコマに回答できません。'; end if;
 if exists(select 1 from wis_schedule_private.answers where practice_id=p.id and user_id=u and auto_fronts is not null)
 then raise exception '表コマに連動中です。先に表コマの回答を変更してください。'; end if;
 if status_arg is null then
   delete from public.wis_attendance where practice_id=p.id and user_id=u;
   return;
 end if;
 if status_arg not in ('出席','遅刻','早退','欠席') or (status_arg<>'出席' and r !~ '[^[:space:]　]')
 then raise exception '出席以外は理由を入力してください。'; end if;
 if status_arg='出席' then r:=''; end if;
 if cardinality(paired_ids)>0 then
   select array_agg(back_id order by back_id) into expected from wis_schedule_private.conflicts where front_id=p.id and user_id=u;
   if status_arg<>'欠席' or expected is distinct from array(select distinct x from unnest(paired_ids) x order by x)
   then raise exception '重なるコマが変更されました。再読み込みしてください。'; end if;
 end if;
 insert into public.wis_attendance(practice_id,user_id,status,reason)
 select x,u,status_arg,r from unnest(array_append(coalesce(paired_ids,'{}'),p.id)) x
 on conflict(practice_id,user_id) do update set status=excluded.status,reason=excluded.reason;
end $$;

create or replace function public.wis_save_practices_v2(genre_arg uuid, practice_arg uuid,
 date_arg date, until_arg date, weekday_arg int, start_arg time, end_arg time, place_arg text, kind_arg text)
returns int language plpgsql security definer set search_path='' as $$
declare added int; d date; place_value text:=btrim(place_arg);
begin
 perform pg_advisory_xact_lock(234871,1);
 perform wis_schedule_private.require_creator(genre_arg);
 if date_arg is null or start_arg is null or end_arg is null or start_arg>=end_arg or
 coalesce(place_value,'')='' or kind_arg is null or kind_arg not in ('normal','front','back')
 then raise exception '日付・時間・場所・区分を確認してください。'; end if;
 if practice_arg is not null then
   update public.wis_practices set practice_date=date_arg,start_time=start_arg,end_time=end_arg,place=place_value,slot_kind=kind_arg
   where id=practice_arg and genre_id=genre_arg;
   if not found then raise exception '対象のコマが見つかりません。'; end if;
   return 1;
 end if;
 if until_arg is null then
   until_arg:=date_arg; weekday_arg:=extract(dow from date_arg)::int;
 end if;
 if weekday_arg is null or weekday_arg not between 0 and 6 or until_arg<date_arg or until_arg-date_arg>730
 then raise exception '曜日と期間（2年以内）を確認してください。'; end if;
 d:=date_arg+((weekday_arg-extract(dow from date_arg)::int+7)%7);
 if d>until_arg then raise exception '期間に指定の曜日がありません。'; end if;
 insert into public.wis_practices(genre_id,practice_date,start_time,end_time,place,slot_kind)
 select genre_arg,d+i,start_arg,end_arg,place_value,kind_arg from generate_series(0,until_arg-d,7) i
 where not exists (select 1 from public.wis_practices p where p.genre_id=genre_arg and p.practice_date=d+i
 and p.start_time=start_arg and p.end_time=end_arg and p.place=place_value and p.slot_kind=kind_arg);
 get diagnostics added=row_count; return added;
end $$;

create or replace function public.wis_remove_practice_v2(practice_arg uuid, expected_count int)
returns void language plpgsql security definer set search_path='' as $$
declare g uuid; n int;
begin
 perform pg_advisory_xact_lock(234871,1);
 select genre_id into strict g from public.wis_practices where id=practice_arg for update;
 perform wis_schedule_private.require_creator(g);
 select count(*) into n from wis_schedule_private.answers where practice_id=practice_arg and status is not null;
 if expected_count is distinct from n then raise exception '回答数が変わりました。確認し直してください。'; end if;
 delete from public.wis_practices where id=practice_arg and genre_id=g;
end $$;

create or replace function public.wis_remove_member_v2(genre_arg uuid, member_arg uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 perform pg_advisory_xact_lock(234871,1);
 perform 1 from public.wis_genres where id=genre_arg for update;
 perform wis_schedule_private.require_creator(genre_arg);
 delete from public.wis_genre_members where genre_id=genre_arg and user_id=member_arg and role='member' and user_id<>auth.uid();
 if not found then raise exception '削除できるコマ生が見つかりません。'; end if;
end $$;

-- Keep legacy display_name readers compatible, including existing roster RPCs.
create table if not exists wis_schedule_private.names(
 user_id uuid primary key references auth.users(id) on delete cascade,
 display_name text not null check (length(display_name) between 1 and 60)
);
insert into wis_schedule_private.names(user_id,display_name)
select user_id,min(btrim(display_name)) from public.wis_genre_members
where btrim(display_name)<>'' group by user_id
having count(distinct btrim(display_name))=1 and length(min(btrim(display_name)))<=60
on conflict do nothing;

create or replace function wis_schedule_private.apply_name() returns trigger
language plpgsql security definer set search_path='' as $$
declare n text;
begin
 perform pg_advisory_xact_lock(hashtextextended(new.user_id::text,468));
 select display_name into n from wis_schedule_private.names where user_id=new.user_id;
 if found then new.display_name:=n; end if;
 return new;
end $$;
drop trigger if exists wis_apply_name_v2 on public.wis_genre_members;
create trigger wis_apply_name_v2 before insert or update of display_name on public.wis_genre_members
for each row execute function wis_schedule_private.apply_name();
update public.wis_genre_members m set display_name=n.display_name from wis_schedule_private.names n
where n.user_id=m.user_id and m.display_name is distinct from n.display_name;

create or replace function public.wis_save_name_v2(name_arg text) returns void
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); n text:=btrim(name_arg);
begin
 if u is null or n is null or length(n) not between 1 and 60 or n !~ '[^[:space:]　]'
 then raise exception '名前を1〜60文字で入力してください。'; end if;
 perform pg_advisory_xact_lock(hashtextextended(u::text,468));
 insert into wis_schedule_private.names values(u,n) on conflict(user_id) do update set display_name=excluded.display_name;
 update public.wis_genre_members set display_name=n where user_id=u and display_name is distinct from n;
end $$;

do $permissions$
declare fn regprocedure;
begin
 for fn in select oid::regprocedure from pg_proc where pronamespace='public'::regnamespace and proname in
 ('wis_show_schedule_v2','wis_roster_v2','wis_answer_v2','wis_save_practices_v2','wis_remove_practice_v2','wis_remove_member_v2','wis_save_name_v2')
 loop
 execute format('revoke all on function %s from public, anon, authenticated',fn);
 execute format('grant execute on function %s to authenticated',fn);
 end loop;
end $permissions$;
revoke all on all tables in schema wis_schedule_private from public,anon,authenticated;
revoke all on all functions in schema wis_schedule_private from public,anon,authenticated;
commit;
