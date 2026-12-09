begin;

alter table public.wis_genre_members add column if not exists is_assistant boolean not null default false;

create or replace function wis_schedule_private.reset_assistant_on_demotion()
returns trigger language plpgsql set search_path='' as $$
begin
  if new.role <> 'creator' then new.is_assistant := false; end if;
  return new;
end $$;

drop trigger if exists wis_reset_assistant_on_demotion on public.wis_genre_members;
create trigger wis_reset_assistant_on_demotion
before update of role on public.wis_genre_members
for each row execute function wis_schedule_private.reset_assistant_on_demotion();

create or replace function public.wis_assistant_members(g uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  perform wis_schedule_private.require_creator(g);
  return (select coalesce(jsonb_agg(user_id),'[]'::jsonb)
          from public.wis_genre_members where genre_id=g and role='creator' and is_assistant);
end $$;

create or replace function public.wis_set_assistant(g uuid, target uuid, assistant boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
  perform pg_advisory_xact_lock(234871,1);
  perform wis_schedule_private.require_creator(g);
  if assistant is null then raise exception '表示する役割を選んでください。'; end if;
  update public.wis_genre_members set role='creator', is_assistant=assistant
  where genre_id=g and user_id=target and (assistant or role='creator');
  if not found then raise exception '対象メンバーが見つかりません。'; end if;
end $$;

create or replace function public.wis_roster_with_checkins(practice_arg uuid)
returns jsonb language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(row_data || jsonb_build_object(
    'checked', c.member_id is not null, 'actual_status', c.actual_status,
    'is_assistant', coalesce(m.is_assistant,false)
  )), '[]'::jsonb)
  from jsonb_array_elements(public.wis_roster_v2(practice_arg)) as roster(row_data)
  join public.wis_practices p on p.id=practice_arg
  join public.wis_genre_members m on m.genre_id=p.genre_id and m.user_id=(row_data->>'user_id')::uuid
  left join wis_schedule_private.practice_checkins c
    on c.practice_id=practice_arg and c.member_id=m.user_id;
$$;

revoke all on function public.wis_assistant_members(uuid), public.wis_set_assistant(uuid,uuid,boolean) from public, anon;
grant execute on function public.wis_assistant_members(uuid), public.wis_set_assistant(uuid,uuid,boolean) to authenticated;
commit;
