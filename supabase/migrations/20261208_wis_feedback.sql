begin;
create schema if not exists wis_feedback_private;
revoke all on schema wis_feedback_private from public, anon, authenticated;

create table if not exists wis_feedback_private.threads (
  id uuid primary key,
  genre_id uuid not null references public.wis_genres(id) on delete cascade,
  unique(id,genre_id)
);
create table if not exists wis_feedback_private.participants (
  thread_id uuid not null,
  genre_id uuid not null,
  user_id uuid not null,
  primary key(thread_id,user_id),
  foreign key(thread_id,genre_id) references wis_feedback_private.threads(id,genre_id) on delete cascade,
  foreign key(genre_id,user_id) references public.wis_genre_members(genre_id,user_id) on delete cascade
);
create table if not exists wis_feedback_private.messages (
  id uuid primary key,
  thread_id uuid not null references wis_feedback_private.threads on delete cascade,
  author uuid not null,
  author_name text not null,
  body text not null check(length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists wis_feedback_message_order on wis_feedback_private.messages(thread_id,created_at);
alter table wis_feedback_private.threads enable row level security;
alter table wis_feedback_private.participants enable row level security;
alter table wis_feedback_private.messages enable row level security;
revoke all on all tables in schema wis_feedback_private from public, anon, authenticated;

create or replace function public.wis_feedback_read(g uuid)
returns jsonb language sql stable security definer set search_path='' as $$
  with me as (select role from public.wis_genre_members where genre_id=g and user_id=auth.uid()),
  contacts as (
    select m.user_id id, m.display_name name from public.wis_genre_members m, me
    where m.genre_id=g and ((me.role='creator' and m.role='member') or (me.role='member' and m.role='creator'))
  ), mine as (
    select p.thread_id id from wis_feedback_private.participants p
    where p.genre_id=g and p.user_id=auth.uid()
  ), conversations as (
    select mine.id,
      (select jsonb_agg(jsonb_build_object('id',p.user_id,'name',m.display_name) order by m.display_name,p.user_id)
       from wis_feedback_private.participants p join public.wis_genre_members m using(genre_id,user_id)
       where p.thread_id=mine.id) people,
      jsonb_agg(jsonb_build_object('id',msg.id,'name',msg.author_name,'body',msg.body,'at',msg.created_at)
         order by msg.created_at,msg.id) messages, max(msg.created_at) latest
    from mine join wis_feedback_private.messages msg on msg.thread_id=mine.id group by mine.id
  )
  select jsonb_build_object('contacts',coalesce((select jsonb_agg(to_jsonb(c) order by name,id) from contacts c),'[]'),
    'threads',coalesce((select jsonb_agg(to_jsonb(c) order by latest desc,id) from conversations c),'[]'));
$$;

create or replace function public.wis_feedback_send(g uuid, draft uuid, body_arg text, recipients uuid[], reply_to uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  sender public.wis_genre_members%rowtype;
  target uuid := coalesce(reply_to,draft);
  allowed_count integer;
begin
  select * into strict sender from public.wis_genre_members where genre_id=g and user_id=auth.uid() for share;
  if draft is null or body_arg is null or length(btrim(body_arg)) not between 1 and 2000 then
    raise exception '本文は1〜2000文字で入力してください。';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(draft::text,0));
  if exists(select 1 from wis_feedback_private.messages where id=draft and author=sender.user_id and thread_id=target)
    and exists(select 1 from wis_feedback_private.participants where thread_id=target and genre_id=g and user_id=sender.user_id)
    then return target; end if;
  if reply_to is null then
    select count(*) into allowed_count from public.wis_genre_members m where m.genre_id=g and m.user_id=any(recipients)
      and ((sender.role='member' and m.role='creator') or (sender.role='creator' and m.role='member'));
    if allowed_count=0 or allowed_count<>cardinality(recipients) or (sender.role='creator' and allowed_count<>1) then
      raise exception '宛先を確認してください。';
    end if;
    insert into wis_feedback_private.threads values(target,g);
    insert into wis_feedback_private.participants select target,g,x from unnest(array_append(recipients,sender.user_id)) x;
  else
    perform 1 from wis_feedback_private.participants where thread_id=reply_to and genre_id=g and user_id=sender.user_id for share;
    if not found then raise exception 'この会話に返信できません。'; end if;
  end if;
  insert into wis_feedback_private.messages(id,thread_id,author,author_name,body)
    values(draft,target,sender.user_id,coalesce(nullif(btrim(sender.display_name),''),'名前未登録'),btrim(body_arg));
  return target;
end $$;
revoke all on function public.wis_feedback_read(uuid), public.wis_feedback_send(uuid,uuid,text,uuid[],uuid) from public,anon;
grant execute on function public.wis_feedback_read(uuid), public.wis_feedback_send(uuid,uuid,text,uuid[],uuid) to authenticated;
commit;
