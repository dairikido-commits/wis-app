begin;

create or replace function wis_schedule_private.protect_creator_role()
returns trigger language plpgsql security definer set search_path='' as $$
declare
  affected_genre uuid;
  new_genre uuid;
  protects_creator boolean := false;
begin
  if tg_op='INSERT' then
    affected_genre := new.genre_id;
    protects_creator := new.role='creator' and not new.is_assistant;
  else
    affected_genre := old.genre_id;
    protects_creator := old.role='creator' and not old.is_assistant;
    if tg_op='UPDATE' then
      new_genre := new.genre_id;
      if new.role is not distinct from old.role
         and new.is_assistant is not distinct from old.is_assistant
         and new.genre_id is not distinct from old.genre_id
         and new.user_id is not distinct from old.user_id then
        return new;
      end if;
      protects_creator := protects_creator or (new.role='creator' and not new.is_assistant);
    end if;
  end if;

  if protects_creator and exists (
    select 1 from public.wis_genre_members
    where genre_id in (affected_genre,new_genre) and user_id=auth.uid() and role='creator' and is_assistant
  ) then
    raise exception 'アシスタントは創作者の権限を変更できません。';
  end if;

  if tg_op='DELETE' then return old; end if;
  return new;
end $$;

revoke all on function wis_schedule_private.protect_creator_role() from public, anon, authenticated;
create or replace trigger wis_protect_creator_role
before insert or update of role,is_assistant,genre_id,user_id or delete on public.wis_genre_members
for each row execute function wis_schedule_private.protect_creator_role();

commit;
