-- Independent of the former estimation tables. Existing rooms are left untouched.
begin;
create schema if not exists spielabend;
revoke all on schema spielabend from public, anon, authenticated;

create table spielabend.shows (
  code text primary key,
  owner_id uuid not null,
  config jsonb not null,
  stage text not null default 'lobby',
  num int not null default 0,
  revision bigint not null default 1,
  starts_at timestamptz,
  factor int
);

create table spielabend.roster (
  id uuid primary key default gen_random_uuid(),
  code text not null references spielabend.shows on delete cascade,
  account uuid,
  name text not null check (length(name) between 1 and 32),
  chips int not null check (chips >= 0),
  points int not null default 0,
  bid int check (bid >= 0 and bid <= 99999),
  side text check (side in ('A','B','single')),
  reply numeric,
  answered_at timestamptz,
  won boolean not null default false,
  gained int not null default 0,
  unique (code, account)
);
create unique index show_names on spielabend.roster(code,lower(name));
alter table spielabend.shows enable row level security;
alter table spielabend.roster enable row level security;

create function spielabend.check_plan(plan jsonb) returns void
language plpgsql set search_path = '' as $$
declare g jsonb;
begin
  if (jsonb_typeof(plan->'games') = 'array' and jsonb_array_length(plan->'games') between 1 and 80
    and (plan->>'chips')::int between 1 and 99999 and length(plan::text) < 200000
    and length(trim(plan->>'title')) between 1 and 60) is not true then
    raise exception 'Prüfe Showtitel, Startchips und Spielplan (1 bis 80 Spiele).';
  end if;
  for g in select value from jsonb_array_elements(plan->'games') loop
    if (length(trim(g->>'title')) between 1 and 80 and length(g->>'rules') <= 1000
      and (g->>'factor')::int between 1 and 100 and (g->>'base')::int between 0 and 999
      and g->>'type' in ('manual','quiz','estimate')
      and g->>'mode' in ('teams','solo','all') and (g->>'size')::int between 1 and 20
      and (g->>'type' = 'manual' or (g->>'mode' = 'all' and length(trim(g->>'question')) between 1 and 500))
    ) is not true then raise exception 'Bitte vervollständige die Spieldaten.'; end if;
    if g->>'type' = 'quiz' and (jsonb_array_length(g->'options') = 4
      and (g->>'answer')::int between 0 and 3 and not exists
      (select from jsonb_array_elements_text(g->'options') t(opt) where coalesce(trim(opt),'') = '')
    ) is not true then raise exception 'Prüfe die vier Antwortmöglichkeiten.'; end if;
    if g->>'type' = 'estimate' and (abs((g->>'answer')::numeric) <= 1e12) is not true then
      raise exception 'Die Lösung der Schätzfrage fehlt.'; end if;
  end loop;
end;
$$;

-- Return only the current public game. Never use account IDs as display IDs.
create function public.show_state(room text, tv boolean default false) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  s spielabend.shows;
  uid uuid := auth.uid();
  master boolean;
  game jsonb;
  revealed boolean;
  finished boolean;
  seats jsonb;
begin
  if uid is null then raise exception 'Anmeldung fehlt.'; end if;
  select * into s from spielabend.shows where code = room;
  if not found then raise exception 'Raum nicht gefunden. Prüfe den Spielcode.'; end if;
  master := s.owner_id = uid and not tv;
  if not tv and not master and not exists(select from spielabend.roster where code = room and account = uid)
    then return null; end if;
  revealed := s.stage in ('lineup','live','result','standings','final');
  finished := s.stage in ('result','standings','final');
  if s.num > 0 then
    game := s.config->'games'->(s.num-1);
    if not finished then game := game - 'answer'; end if;
    if not finished and s.stage <> 'live' then game := game - 'question' - 'options'; end if;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', id, 'name', name, 'chips', chips, 'points', points,
    'mine', mine, 'manual', account is null, 'submitted', bid is not null,
    'bid', case when mine or revealed then bid end, 'side', side,
    'answered', answered_at is not null,
    'reply', case when mine or finished then reply end,
    'ms', case when finished then round(extract(epoch from (answered_at-s.starts_at))*1000) end,
    'won', won, 'gained', gained
  ) order by points desc, lower(name)), '[]') into seats
  from (select *, coalesce(account = uid and not tv,false) as mine from spielabend.roster where code = room) p;
  return jsonb_build_object(
    'code',room,'stage',s.stage,'num',s.num,'revision',s.revision,'players',seats,
    'host',master,'title',s.config->>'title','image',s.config->>'image',
    'startChips',s.config->'chips','count',jsonb_array_length(s.config->'games'),
    'plan',case when master then s.config end,'game',game,'factor',s.factor,
    'start', extract(epoch from s.starts_at)*1000, 'now',extract(epoch from clock_timestamp())*1000
  );
end;
$$;

-- The server owns every transition and serializes concurrent submissions per room.
create function public.show_action(room text, action text, data jsonb default '{}') returns text
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  received timestamptz := clock_timestamp();
  s spielabend.shows;
  p spielabend.roster;
  g jsonb;
  who text;
  amount numeric;
  best numeric;
  fastest timestamptz;
  a int;
  b int;
  mult int;
begin
  if uid is null then raise exception 'Anmeldung fehlt.'; end if;
  if action = 'create' then
    perform spielabend.check_plan(data);
    loop
      room := upper(left(gen_random_uuid()::text,8));
      insert into spielabend.shows(code,owner_id,config) values(room,uid,data)
      on conflict do nothing;
      exit when found;
    end loop;
    return room;
  end if;
  select * into s from spielabend.shows where code = room for update;
  if not found then raise exception 'Raum nicht gefunden. Prüfe den Spielcode.'; end if;
  if action <> 'join' and (data->>'stage' is distinct from s.stage or (data->>'num')::int is distinct from s.num) then
    raise exception 'Die Show ist schon weiter. Bitte prüfe den aktuellen Stand.';
  end if;
  if action not in ('join','bid','answer') and s.owner_id <> uid then
    raise exception 'Nur für die Spielleitung.'; end if;
  g := s.config->'games'->(s.num-1);
  if action in ('join','add') then
    if action = 'join' and (s.owner_id = uid or exists(select from spielabend.roster where code = room and account = uid))
      then return room; end if;
    if s.stage <> 'lobby' then raise exception 'Die Show läuft bereits.'; end if;
    who := btrim(data->>'name');
    if coalesce(length(who),0) not between 1 and 32 then raise exception 'Bitte gib einen Namen ein.'; end if;
    if exists(select from spielabend.roster where code = room and lower(name) = lower(who))
      then raise exception 'Dieser Name ist bereits vergeben.'; end if;
    insert into spielabend.roster(code,account,name,chips)
      values(room,case when action = 'join' then uid end,who,(s.config->>'chips')::int);
  elsif action = 'remove' and s.stage = 'lobby' then
    delete from spielabend.roster where code = room and id = (data->>'id')::uuid;
  elsif action = 'configure' and s.stage = 'lobby' then
    perform spielabend.check_plan(data->'plan');
    s.config := data->'plan';
    update spielabend.roster set chips = (s.config->>'chips')::int where code = room;
  elsif (action = 'next' and s.stage in ('lobby','standings')) or
        (action = 'restart' and s.stage in ('bet','lineup','live')) then
    if not exists(select from spielabend.roster where code = room) then raise exception 'Es fehlen noch Spieler.'; end if;
    if action = 'next' then s.num := s.num+1; end if;
    if s.num > jsonb_array_length(s.config->'games') then raise exception 'Spielplan beendet.'; end if;
    s.stage := 'intro';
    s.starts_at := null;
    s.factor := null;
    update spielabend.roster set bid=null,side=null,reply=null,answered_at=null,won=false,gained=0 where code=room;
  elsif action = 'bet' and s.stage = 'intro' then
    s.stage := 'bet';
  elsif action in ('bid','answer') then
    select * into p from spielabend.roster where code = room and
      (account=uid or (s.owner_id=uid and id=(data->>'id')::uuid and account is null));
    if not found then raise exception 'Kein Spieler in diesem Raum.'; end if;
    amount := (data->>'value')::numeric;
    if action = 'bid' and s.stage = 'bet' and p.bid is null then
      if (amount between 0 and p.chips and trunc(amount)=amount) is not true then
        raise exception 'Dieser Einsatz ist ungültig.'; end if;
      update spielabend.roster set bid=amount where id=p.id;
    elsif action = 'answer' and s.stage = 'live' and p.side is not null and p.reply is null
          and g->>'type' in ('quiz','estimate') then
      if received < s.starts_at then raise exception 'Bitte warte auf den Start.'; end if;
      if (abs(amount) <= 1e12) is not true or (g->>'type' = 'quiz' and amount not in (0,1,2,3))
        then raise exception 'Ungültige Antwort.'; end if;
      update spielabend.roster set reply=amount,answered_at=received where id=p.id;
    else raise exception 'Keine weitere Abgabe möglich.'; end if;
  elsif action = 'close' and s.stage = 'bet' then
    if not exists(select from spielabend.roster where code=room and bid is not null)
      then raise exception 'Es fehlt noch ein Gebot.'; end if;
    -- The draw is persisted so a refresh cannot change the proposed teams.
    with ranked as (
      select id,row_number() over(order by bid desc, random()) as pos
      from spielabend.roster where code=room and bid is not null
    ) update spielabend.roster r set side = case
      when g->>'mode' = 'all' then 'single'
      when g->>'mode' = 'solo' then case when pos=1 then 'A' else 'B' end
      when pos <= 2*(g->>'size')::int then case when pos%2=1 then 'A' else 'B' end
    end from ranked where r.id=ranked.id;
    s.stage := 'lineup';
  elsif action = 'play' and s.stage = 'lineup' then
    if g->>'mode' <> 'all' then
      update spielabend.roster set side = case when data->'sides'->>id::text in ('A','B')
        then data->'sides'->>id::text end where code=room and bid is not null;
      select count(*) filter(where side='A'),count(*) filter(where side='B') into a,b
        from spielabend.roster where code=room;
      if a=0 or b=0 or (g->>'mode'='solo' and a<>1) or
        (g->>'mode'='teams' and greatest(a,b)>(g->>'size')::int)
        then raise exception 'Prüfe beide Teams und die Anzahl der Plätze.'; end if;
    end if;
    s.stage := 'live';
    s.starts_at := clock_timestamp() + case when g->>'type'='manual' then interval '0' else interval '5 seconds' end;
  elsif action = 'score' and s.stage = 'live' then
    mult := (data->>'factor')::int;
    if mult is null or mult not between 1 and 100 then raise exception 'Faktor von 1 bis 100 wählen.'; end if;
    if received < s.starts_at then raise exception 'Der Countdown läuft noch.'; end if;
    if g->>'type'='quiz' then
      select min(answered_at) into fastest from spielabend.roster where code=room and reply=(g->>'answer')::numeric;
      update spielabend.roster set won=coalesce(answered_at=fastest and reply=(g->>'answer')::numeric,false) where code=room;
    elsif g->>'type'='estimate' then
      select min(abs(reply-(g->>'answer')::numeric)) into best from spielabend.roster where code=room;
      update spielabend.roster set won=coalesce(abs(reply-(g->>'answer')::numeric)=best,false) where code=room;
    else
      update spielabend.roster set won = side is not null and coalesce(case when side='single'
        then (data->'winners') ? id::text else side=data->>'winner' end,false) where code=room;
      if not exists(select from spielabend.roster where code=room and won)
        then raise exception 'Wähle den Gewinner aus.'; end if;
    end if;
    update spielabend.roster set gained=case when won then (g->>'base')::int+bid*mult else 0 end,
      chips=chips-bid where code=room and side is not null;
    update spielabend.roster set points=points+gained where code=room;
    s.factor := mult;
    s.stage := 'result';
  elsif action='undo' and s.stage='result' and g->>'type'='manual' then
    update spielabend.roster set points=points-gained, gained=0, won=false,
      chips=chips+case when side is null then 0 else bid end where code=room;
    s.stage := 'live';
  elsif action='standings' and s.stage='result' then
    s.stage := 'standings';
  elsif action='adjust' and s.stage='standings' then
    if ((data->>'chips')::int between 0 and 99999 and (data->>'points')::int between 0 and 999999999)
      is not true then raise exception 'Prüfe Punkte und Chips.'; end if;
    update spielabend.roster set points=(data->>'points')::int,chips=(data->>'chips')::int
      where code=room and id=(data->>'id')::uuid;
  elsif action='finish' and s.stage in ('intro','standings') then
    s.stage := 'final';
  elsif action='skip' and s.stage='intro' then
    s.stage := 'standings';
  else raise exception 'Dieser Schritt ist gerade nicht möglich.'; end if;
  update spielabend.shows set config=s.config,stage=s.stage,num=s.num,starts_at=s.starts_at,
    factor=s.factor,revision=revision+1 where code=room;
  if to_regprocedure('realtime.send(jsonb,text,text,boolean)') is not null then
    perform realtime.send('{}'::jsonb, 'changed', 'show-'||room, false);
  end if;
  return room;
end;
$$;
revoke all on function public.show_state(text,boolean), public.show_action(text,text,jsonb) from public,anon;
grant execute on function public.show_state(text,boolean), public.show_action(text,text,jsonb) to authenticated;
commit;
