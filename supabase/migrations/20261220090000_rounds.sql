-- Upgrade the existing show in place. A bid and the resulting lineup last for the whole game.
begin;
alter table spielabend.shows
  add column question_no int not null default 1,
  add column buzzer_id uuid,
  add column attempt int not null default 0;
alter table spielabend.roster
  add column hits int not null default 0,
  add column metric numeric not null default 0,
  add column question_place int,
  add column place int,
  add column spent int not null default 0;

-- Convert old single questions. Keep settled scores and the exact refund for an open undo.
update spielabend.roster r set spent=coalesce(bid,0),place=case when won then 1 end
  from spielabend.shows s where s.code=r.code and s.stage='result' and r.side is not null;
update spielabend.shows s set config=jsonb_set(config,'{games}',(
  select jsonb_agg((g - 'question' - 'options' - 'answer') || jsonb_build_object('prize',20,'tiered',false)
    || case when g->>'type'='manual' then '{}'::jsonb else jsonb_build_object('questions',
      jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('question',g->'question',
        'answer',g->'answer','options',g->'options')))) end order by n)
  from jsonb_array_elements(s.config->'games') with ordinality t(g,n)
)), revision=revision+1;
-- An unplayed free-for-all no longer needs a draw.
update spielabend.shows set stage='intro' where stage in ('bet','lineup')
  and config->'games'->(num-1)->>'mode'='all';
update spielabend.roster r set bid=null,side=null
  from spielabend.shows s where s.code=r.code and s.stage='intro';

create or replace function spielabend.check_plan(plan jsonb) returns void
language plpgsql set search_path = '' as $$
declare g jsonb; q jsonb;
begin
  if octet_length(plan::text) > 4000000 then
    raise exception 'Spielplan zu groß. Bitte verwende kleinere Bilder oder Bildlinks.';
  end if;
  if (jsonb_typeof(plan->'games') = 'array' and jsonb_array_length(plan->'games') between 1 and 80
    and (plan->>'chips')::int between 1 and 99999
    and length(trim(plan->>'title')) between 1 and 60) is not true then
    raise exception 'Prüfe Showtitel, Startchips und Spielplan (1 bis 80 Spiele).';
  end if;
  if plan ? 'prizes' and (jsonb_array_length(plan->'prizes')=3 and not exists(
    select from jsonb_array_elements(plan->'prizes') t(p)
    where jsonb_typeof(p)<>'object' or length(p->>'title')>120
  )) is not true then raise exception 'Prüfe die drei Preise.'; end if;
  for g in select value from jsonb_array_elements(plan->'games') loop
    if (length(trim(g->>'title')) between 1 and 80 and length(g->>'rules') <= 1000
      and g->>'type' in ('manual','quiz','estimate','buzzer')
      and g->>'mode' in ('teams','solo','all') and (g->>'size')::int between 1 and 20
      and (not g ? 'tiered' or jsonb_typeof(g->'tiered')='boolean')
      and case when g->>'mode'='all' then (g->>'prize')::int between 1 and 99999
        else (g->>'factor')::int between 1 and 100 and (g->>'base')::int between 0 and 999 end
    ) is not true then raise exception 'Bitte vervollständige die Spieldaten.'; end if;
    if g->>'type'='manual' then continue; end if;
    if (jsonb_typeof(g->'questions')='array' and jsonb_array_length(g->'questions') between 1 and 100)
      is not true then raise exception 'Gib 1 bis 100 Fragen pro Spiel ein.'; end if;
    for q in select value from jsonb_array_elements(g->'questions') loop
      if (length(trim(q->>'question')) between 1 and 500) is not true then
        raise exception 'Bitte gib den Fragetext ein.'; end if;
      if g->>'type' = 'quiz' and (jsonb_array_length(q->'options') = 4
        and (q->>'answer')::int between 0 and 3 and not exists
        (select from jsonb_array_elements_text(q->'options') t(opt) where length(trim(coalesce(opt,''))) not between 1 and 150)
      ) is not true then raise exception 'Prüfe die vier Antwortmöglichkeiten.'; end if;
      if g->>'type' = 'estimate' and (abs((q->>'answer')::numeric) <= 1e12) is not true then
        raise exception 'Die Lösung der Schätzfrage fehlt.'; end if;
      if g->>'type' = 'buzzer' and length(q->>'answer') > 500 then
        raise exception 'Die Lösung ist zu lang.'; end if;
    end loop;
  end loop;
end;
$$;

-- Collapse individual answers to one result per side before ranking competitors.
create function spielabend.grade_question(s spielabend.shows, g jsonb) returns void
language plpgsql set search_path = '' as $$
declare
  kind text := g->>'type';
  q jsonb := g->'questions'->(s.question_no-1);
begin
  with best as (
    select coalesce(nullif(side,'single'),id::text) as competitor,
      min(case when kind='estimate' then abs(reply-(q->>'answer')::numeric)
               else extract(epoch from (answered_at-s.starts_at)) end) as value
    from spielabend.roster
    where code=s.code and side is not null and reply is not null
      and case kind when 'quiz' then reply=(q->>'answer')::numeric when 'buzzer' then reply=1 else true end
    group by 1
  ), ranked as (
    select *,rank() over(order by value) as pos from best
  )
  update spielabend.roster r set question_place=pos, hits=hits+1,
    -- Rank sums let estimates in different units carry equal weight.
    metric=metric+case when kind='estimate' then pos else value end
  from ranked where r.code=s.code and r.side is not null
    and coalesce(nullif(r.side,'single'),r.id::text)=competitor;
end;
$$;

create function spielabend.settle(room text, g jsonb, mult int) returns void
language plpgsql set search_path = '' as $$
begin
  if g->>'type'<>'manual' then
    with competitors as (
      select distinct coalesce(nullif(side,'single'),id::text) as competitor,hits,metric
      from spielabend.roster where code=room and side is not null and hits>0
    ), ranked as (
      select competitor,rank() over(order by hits desc,metric) as pos from competitors
    )
    update spielabend.roster r set place=pos from ranked
      where r.code=room and r.side is not null and coalesce(nullif(r.side,'single'),r.id::text)=competitor;
  end if;
  update spielabend.roster set won=coalesce(place=1,false),
    spent=case when g->>'mode'='all' then 0 else least(chips,bid) end,
    gained=round(
      (case when g->>'mode'='all' then (g->>'prize')::int else (g->>'base')::int+bid*mult end)
      * case when place=1 then 1 when (g->>'tiered')::boolean and place=2 then 0.50
             when (g->>'tiered')::boolean and place=3 then 0.25 else 0 end)
    where code=room and side is not null;
  update spielabend.roster set points=points+gained,chips=chips-spent where code=room and side is not null;
end;
$$;

-- No future questions, solutions, private replies or account IDs in public views.
create function public.show_state(room text, tv boolean, known_revision bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  s spielabend.shows;
  uid uuid := auth.uid();
  master boolean;
  game jsonb;
  q jsonb;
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
  -- Avoid resending the plan and all its images on every heartbeat.
  if known_revision = s.revision then return jsonb_build_object('revision',s.revision); end if;
  revealed := s.stage in ('lineup','live','review','result','standings','final');
  finished := s.stage in ('review','result','standings','final');
  if s.num > 0 then
    game := s.config->'games'->(s.num-1);
    q := game->'questions'->(s.question_no-1);
    game := (game - 'questions') || jsonb_build_object('questionCount',coalesce(jsonb_array_length(game->'questions'),0));
    if q is not null and s.stage in ('live','review','result') then
      game := game || jsonb_build_object('question',q->'question','questionImage',q->'image','options',q->'options');
      if finished or (master and game->>'type'='buzzer') then
        game := game || jsonb_build_object('answer',q->'answer');
      end if;
    end if;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', id, 'name', name, 'chips', chips, 'points', points,
    'mine', mine, 'manual', account is null, 'submitted', bid is not null,
    'bid', case when mine or revealed then bid end, 'side', side,
    'answered', answered_at is not null,
    'reply', case when mine or finished then reply end,
    'ms', case when finished then round(extract(epoch from (answered_at-s.starts_at))*1000) end,
    'won', won, 'gained', gained, 'place', place, 'questionPlace',question_place,
    'hits',hits,'metric',metric
  ) order by points desc, lower(name)), '[]') into seats
  from (select *, coalesce(account = uid and not tv,false) as mine from spielabend.roster where code = room) p;
  return jsonb_build_object(
    'code',room,'stage',s.stage,'num',s.num,'revision',s.revision,'players',seats,
    'host',master,'title',s.config->>'title','image',case when s.stage='lobby' then s.config->>'image' end,
    'startChips',s.config->'chips','count',jsonb_array_length(s.config->'games'),
    'plan',case when master and s.stage='lobby' then s.config end,'game',game,'factor',s.factor,
    'prizes',case when s.stage='final' then s.config->'prizes' end,
    'questionNo',s.question_no,'buzzerId',s.buzzer_id,'attempt',s.attempt,
    'start', extract(epoch from s.starts_at)*1000, 'now',extract(epoch from clock_timestamp())*1000
  );
end;
$$;

revoke all on function public.show_state(text,boolean,bigint) from public,anon;
grant execute on function public.show_state(text,boolean,bigint) to authenticated;

-- Keep the two-argument API for clients without a cached snapshot.
create or replace function public.show_state(room text, tv boolean default false) returns jsonb
language sql stable security definer set search_path = '' as $$
  select public.show_state(room,tv,null)
$$;

-- The server owns every transition and serializes concurrent submissions per room.
create or replace function public.show_action(room text, action text, data jsonb default '{}') returns text
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  received timestamptz := clock_timestamp();
  s spielabend.shows;
  p spielabend.roster;
  g jsonb;
  who text;
  amount numeric;
  correct boolean;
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
  if action not in ('join','bid','answer','buzz') and s.owner_id <> uid then
    raise exception 'Nur für die Spielleitung.'; end if;
  g := s.config->'games'->(s.num-1);
  if s.stage='live' and g->>'type'<>'manual' and (data->>'questionNo')::int is distinct from s.question_no then
    raise exception 'Die Frage hat sich geändert.';
  end if;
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
    update spielabend.shows set config=s.config where code=room;
    update spielabend.roster set chips = (s.config->>'chips')::int where code = room;
  elsif (action = 'next' and s.stage in ('lobby','standings')) or
        (action = 'restart' and s.stage in ('bet','lineup','live','review')) then
    if not exists(select from spielabend.roster where code = room) then raise exception 'Es fehlen noch Spieler.'; end if;
    if action = 'next' then s.num := s.num+1; end if;
    if s.num > jsonb_array_length(s.config->'games') then raise exception 'Spielplan beendet.'; end if;
    s.stage := 'intro';
    s.starts_at := null;
    s.factor := null;
    s.question_no := 1;
    s.buzzer_id := null;
    s.attempt := 0;
    update spielabend.roster set bid=null,side=null,reply=null,answered_at=null,won=false,gained=0,
      spent=0,hits=0,metric=0,place=null,question_place=null where code=room;
  elsif action = 'bet' and s.stage = 'intro' and g->>'mode'<>'all' then
    s.stage := 'bet';
  elsif action in ('bid','answer','buzz') then
    select * into p from spielabend.roster where code = room and
      (account=uid or (s.owner_id=uid and id=(data->>'id')::uuid and account is null));
    if not found then raise exception 'Kein Spieler in diesem Raum.'; end if;
    amount := (data->>'value')::numeric;
    if action = 'bid' and s.stage = 'bet' and g->>'mode'<>'all' and p.bid is null then
      if (amount between 0 and greatest(1,p.chips) and trunc(amount)=amount) is not true then
        raise exception 'Dieser Einsatz ist ungültig.'; end if;
      update spielabend.roster set bid=amount where id=p.id;
    elsif s.stage='live' and p.side is not null and p.answered_at is null then
      if received < s.starts_at then raise exception 'Bitte warte auf den Start.'; end if;
      if action='answer' and g->>'type' in ('quiz','estimate') then
        if (abs(amount) <= 1e12) is not true or (g->>'type' = 'quiz' and amount not in (0,1,2,3))
          then raise exception 'Ungültige Antwort.'; end if;
        update spielabend.roster set reply=amount,answered_at=received where id=p.id;
      elsif action='buzz' and g->>'type'='buzzer' then
        if s.buzzer_id is not null or (data->>'attempt')::int is distinct from s.attempt then
          raise exception 'Jemand war schneller.'; end if;
        if p.side<>'single' and exists(select from spielabend.roster
          where code=room and side=p.side and answered_at is not null) then
          raise exception 'Dein Team hat bereits gebuzzert.'; end if;
        s.buzzer_id := p.id;
        update spielabend.roster set answered_at=received where id=p.id;
      else raise exception 'Keine weitere Abgabe möglich.'; end if;
    else raise exception 'Keine weitere Abgabe möglich.'; end if;
  elsif action = 'close' and s.stage = 'bet' and g->>'mode'<>'all' then
    if not exists(select from spielabend.roster where code=room and bid is not null)
      then raise exception 'Es fehlt noch ein Gebot.'; end if;
    with ranked as (
      select id,row_number() over(order by bid desc, random()) as pos
      from spielabend.roster where code=room and bid is not null
    ) update spielabend.roster r set side = case
      when g->>'mode' = 'solo' then case when pos=1 then 'A' else 'B' end
      when pos <= 2*(g->>'size')::int then case when pos%2=1 then 'A' else 'B' end
    end from ranked where r.id=ranked.id;
    s.stage := 'lineup';
  elsif (action='play' and s.stage='intro' and g->>'mode'='all') or
        (action='play' and s.stage='lineup' and g->>'mode'<>'all') or
        (action='nextQuestion' and s.stage='review') then
    if action='nextQuestion' then
      s.question_no := s.question_no+1;
      s.attempt := 0;
      update spielabend.roster set reply=null,answered_at=null,question_place=null where code=room;
    elsif g->>'mode'='all' then
      update spielabend.roster set side='single' where code=room;
    else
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
  elsif action in ('score','judge') and s.stage='live' then
    if received < s.starts_at then raise exception 'Der Countdown läuft noch.'; end if;
    if g->>'mode'<>'all' then
      mult := coalesce((data->>'factor')::int,s.factor,(g->>'factor')::int);
      if mult not between 1 and 100 then raise exception 'Faktor von 1 bis 100 wählen.'; end if;
      s.factor := mult;
    end if;
    if action='judge' then
      if g->>'type'<>'buzzer' or s.buzzer_id is null or (data->>'id')::uuid is distinct from s.buzzer_id
        or jsonb_typeof(data->'correct') is distinct from 'boolean' then
        raise exception 'Keine passende Buzzer-Antwort.'; end if;
      correct := (data->>'correct')::boolean;
      update spielabend.roster set reply=case when correct then 1 else 0 end where id=s.buzzer_id;
      s.buzzer_id := null;
      s.attempt := s.attempt+1;
    elsif g->>'type'='buzzer' and (s.buzzer_id is not null or (data->>'attempt')::int is distinct from s.attempt) then
      raise exception 'Bitte bewerte zuerst die Buzzer-Antwort.';
    end if;
    -- After a miss only the other players/sides may buzz again.
    if correct is false and exists (
      select from spielabend.roster r where r.code=room and r.side is not null and r.answered_at is null
        and (r.side='single' or not exists(select from spielabend.roster t
          where t.code=room and t.side=r.side and t.answered_at is not null))
    ) then
      s.stage := 'live';
    else
      if g->>'type'='manual' then
        update spielabend.roster set place=case
          when side<>'single' then case when side=data->>'winner' then 1 else 2 end
          when (g->>'tiered')::boolean then case when data->'places'->>id::text in ('1','2','3')
            then (data->'places'->>id::text)::int end
          when (data->'winners') ? id::text then 1 end
          where code=room and side is not null;
        if not exists(select from spielabend.roster where code=room and place=1)
          then raise exception 'Wähle den ersten Platz aus.'; end if;
      else
        perform spielabend.grade_question(s,g);
      end if;
      if g->>'type'<>'manual' and s.question_no < jsonb_array_length(g->'questions') then
        s.stage := 'review';
      else
        perform spielabend.settle(room,g,mult);
        s.stage := 'result';
      end if;
    end if;
  elsif action='undo' and s.stage='result' and g->>'type'='manual' then
    update spielabend.roster set points=points-gained, gained=0, won=false, place=null,
      chips=chips+spent,spent=0 where code=room;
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
  update spielabend.shows set stage=s.stage,num=s.num,starts_at=s.starts_at,
    factor=s.factor,question_no=s.question_no,buzzer_id=s.buzzer_id,attempt=s.attempt,revision=revision+1 where code=room;
  if to_regprocedure('realtime.send(jsonb,text,text,boolean)') is not null then
    perform realtime.send('{}'::jsonb, 'changed', 'show-'||room, false);
  end if;
  return room;
end;
$$;
commit;
