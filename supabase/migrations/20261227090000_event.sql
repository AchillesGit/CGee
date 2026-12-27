-- Event defaults: fixed prizes, individual qualifiers, jury phones and host counters.
begin;
alter table spielabend.shows add column if not exists round_data jsonb not null default '{}';
create table if not exists spielabend.officials (
  code text not null references spielabend.shows on delete cascade,
  account uuid not null,
  name text not null,
  primary key(code, account),
  unique(code, name)
);
alter table spielabend.officials enable row level security;
create or replace function spielabend.check_plan(plan jsonb) returns void
language plpgsql set search_path = '' as $$
declare g jsonb; q jsonb; media_valid boolean;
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
  if plan->>'playerCount' is not null and ((plan->>'playerCount')::int between 1 and 40) is not true then raise exception 'Prüfe die Spielerzahl.'; end if;
  if (not plan ? 'minBid' or (plan->>'minBid')::int between 0 and 99999) is not true
    or (not plan ? 'maxBid' or (plan->>'maxBid')::int between coalesce((plan->>'minBid')::int,1) and 99999) is not true
    or (plan ? 'freeChip' and jsonb_typeof(plan->'freeChip')<>'boolean') then
    raise exception 'Prüfe Mindest- und Maximalgebot.'; end if;
  if plan ? 'hostNames' and (jsonb_typeof(plan->'hostNames')='array' and jsonb_array_length(plan->'hostNames')=2
    and not exists(select from jsonb_array_elements_text(plan->'hostNames') t(n) where length(trim(n)) not between 1 and 32)) is not true
    then raise exception 'Gib zwei Namen für die Spielleitung ein.'; end if;
  if plan ? 'soundtracks' then
    raise exception 'Musik bitte pro Spiel als eigene Audiodatei auswählen oder Keine Musik verwenden.';
  end if;
  for g in select value from jsonb_array_elements(plan->'games') loop
    -- Keep media validation installed by the online media migrations.
    if to_regprocedure('spielabend.check_media(jsonb,text)') is not null then
      execute 'select spielabend.check_media($1,''audio'') and spielabend.check_media($2,''video'')'
        into media_valid using g->'audio',g->'video';
      if not coalesce(media_valid,false) or
        (g->>'music'='custom' and jsonb_typeof(g->'audio') is distinct from 'object') or
        (g ? 'music' and coalesce(g->>'music','') not in ('custom','off')) or
        (coalesce(g->'video','null'::jsonb) not in ('null'::jsonb,'""'::jsonb) and g->>'type' not in ('manual','laughter')) then
        raise exception 'Prüfe die lokalen Medien und den Spieltyp.';
      end if;
    end if;
    if (length(trim(g->>'title')) between 1 and 80 and length(g->>'rules') <= 1000
      and g->>'type' in ('manual','quiz','estimate','buzzer','jury','objects','laughter')
      and g->>'mode' in ('teams','solo','all','entrants') and (g->>'size')::int between 1 and 20
      and (not g ? 'tiered' or jsonb_typeof(g->'tiered')='boolean')
      and (not g ? 'fixed' or jsonb_typeof(g->'fixed')='boolean')
      and case when g->>'mode'='all' or (g->>'fixed')::boolean then (g->>'prize')::int between 1 and 99999
        else (g->>'factor')::int between 1 and 100 and (g->>'base')::int between 0 and 999 end
    ) is not true then raise exception 'Bitte vervollständige die Spieldaten.'; end if;
    if g ? 'tieQuestions' and (jsonb_typeof(g->'tieQuestions')='array' and jsonb_array_length(g->'tieQuestions') between 1 and 10
      and not exists(select from jsonb_array_elements(g->'tieQuestions') t(tq) where
        (length(trim(tq->>'question')) between 1 and 500 and abs((tq->>'answer')::numeric)<=1e12) is not true)) is not true
      then raise exception 'Prüfe die Stechfragen.'; end if;
    if g ? 'podium' and (jsonb_typeof(g->'podium')='array' and jsonb_array_length(g->'podium')=3
      and not exists(select from jsonb_array_elements_text(g->'podium') t(n) where n::int not between 0 and 99999)) is not true
      then raise exception 'Prüfe die Punkte für Platz 1 bis 3.'; end if;
    if g ? 'target' and ((g->>'target')::int between 1 and 1000) is not true
      then raise exception 'Prüfe die Zielpunktzahl.'; end if;
    if g ? 'regularCount' and ((g->>'regularCount')::int between 1 and jsonb_array_length(g->'questions')) is not true
      then raise exception 'Prüfe die Anzahl der regulären Fragen.'; end if;
    if g->>'type'='jury' and (g->>'mode'='entrants' and jsonb_typeof(g->'candidates')='array'
      and jsonb_array_length(g->'candidates') between 2 and 30 and not exists
      (select from jsonb_array_elements_text(g->'candidates') t(n) where length(trim(n)) not between 1 and 32)) is not true
      then raise exception 'Prüfe Modus und Namensauswahl der Jury.'; end if;
    if g->>'type' in ('manual','objects','laughter') then continue; end if;
    if (jsonb_typeof(g->'questions')='array' and jsonb_array_length(g->'questions') between 1 and 100)
      is not true then raise exception 'Gib 1 bis 100 Fragen pro Spiel ein.'; end if;
    for q in select value from jsonb_array_elements(g->'questions') loop
      if q ? 'answerImage' and (
        jsonb_typeof(q->'answerImage')='string' and (
          q->>'answerImage'='' or
          (length(q->>'answerImage')<=180000 and q->>'answerImage' ~ '^data:image/jpeg;base64,[A-Za-z0-9+/=]+$') or
          (length(q->>'answerImage')<=500 and q->>'answerImage' ~ '^(https://|([.]/)?assets/)[^[:space:]]+$')
        )
      ) is not true then raise exception 'Prüfe das Antwortbild (PNG/JPEG hochladen oder Bildlink eingeben).'; end if;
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
create or replace function spielabend.grade_question(s spielabend.shows, g jsonb) returns void
language plpgsql set search_path = '' as $$
declare
  kind text := g->>'type';
  q jsonb := g->'questions'->(s.question_no-1);
begin
  if kind='jury' then
    update spielabend.roster r set question_place=null, hits=hits+(
      select count(*) from (
        select reply as vote from spielabend.roster where code=s.code and side is null and reply is not null
        union all select value::text::numeric from jsonb_each(s.round_data->'votes') where coalesce((g->>'juryHosts')::boolean,false)
      ) v where v.vote=r.reply
    ) where r.code=s.code and r.side is not null;
    return;
  end if;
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
  update spielabend.roster r set question_place=pos, hits=hits+case when (g->>'estimatePoints')::boolean
      then (select count(*) from spielabend.roster where code=s.code and side is not null)::int-pos::int+1 else 1 end,
    -- Rank sums let estimates in different units carry equal weight.
    metric=metric+case when kind='estimate' then pos else value end
  from ranked where r.code=s.code and r.side is not null
    and coalesce(nullif(r.side,'single'),r.id::text)=competitor;
end;
$$;

create or replace function spielabend.settle(room text, g jsonb, mult int) returns void
language plpgsql set search_path = '' as $$
begin
  if g->>'type' not in ('manual','laughter','objects') then
    with competitors as (
      select distinct coalesce(nullif(side,'single'),id::text) as competitor,hits,metric
      from spielabend.roster where code=room and side is not null and hits>0
    ), ranked as (
      select competitor,rank() over(order by hits desc,case when coalesce((g->>'manualTie')::boolean,false) or coalesce((g->>'estimatePoints')::boolean,false) or g->>'type'='jury' then 0 else metric end) as pos from competitors
    )
    update spielabend.roster r set place=pos from ranked
      where r.code=room and r.side is not null and coalesce(nullif(r.side,'single'),r.id::text)=competitor;
  end if;
  update spielabend.roster set won=coalesce(place=1,false),
    spent=case when g->>'mode'='all' then 0 else least(chips,bid) end,
    gained=case when g ? 'podium' then coalesce((g->'podium'->>(place-1))::int,0)
      else round(
      (case when g->>'mode'='all' or (g->>'fixed')::boolean then (g->>'prize')::numeric else (g->>'base')::int+bid*mult end)
      / case when coalesce((g->>'splitPrize')::boolean,false) then greatest(1,
          (select count(*) from spielabend.roster w where w.code=room and w.place=1)) else 1 end
      * case when place=1 then 1 when (g->>'tiered')::boolean and place=2 then 0.50
             when (g->>'tiered')::boolean and place=3 then 0.25 else 0 end) end
    where code=room and side is not null;
  update spielabend.roster set points=points+gained,chips=chips-spent where code=room and side is not null;
end;
$$;

-- Both the final incoming answer and a forced reveal use the same estimate transition.
create or replace function spielabend.grade_event_estimate(s spielabend.shows, g jsonb) returns spielabend.shows
language plpgsql set search_path = '' as $$
begin
  if clock_timestamp()<s.starts_at then raise exception 'Der Countdown läuft noch.'; end if;
  if coalesce((s.round_data->>'estimateTie')::boolean,false) then
    with ranked as (
      select id,place+rank() over(partition by place order by abs(reply-(g->'tieQuestions'->(s.round_data->>'tieIndex')::int->>'answer')::numeric) nulls last)-1 as pos
        from spielabend.roster where code=s.code and (s.round_data->'tiePool') ? id::text
    ) update spielabend.roster r set place=ranked.pos,question_place=ranked.pos from ranked where r.id=ranked.id;
    if exists(select from spielabend.roster where code=s.code and place<=3 group by place having count(*)>1) then
      if (s.round_data->>'tieIndex')::int+1<jsonb_array_length(g->'tieQuestions') then
        s.round_data := s.round_data || jsonb_build_object('estimatePending',true,'nextTieIndex',(s.round_data->>'tieIndex')::int+1);
        s.stage := 'review';
      else s.stage := 'tiebreak'; end if;
    else
      perform spielabend.settle(s.code,g || jsonb_build_object('type','manual'),s.factor);
      s.stage := 'result';
    end if;
  else
    perform spielabend.grade_question(s,g);
    if s.question_no<jsonb_array_length(g->'questions') then s.stage := 'review';
    else
      with ranked as (select id,rank() over(order by hits desc) as pos from spielabend.roster where code=s.code and side is not null)
        update spielabend.roster r set place=pos from ranked where r.id=ranked.id;
      if g ? 'tieQuestions' and exists(select from spielabend.roster where code=s.code and place<=3 group by place having count(*)>1) then
        s.round_data := jsonb_build_object('estimatePending',true,'nextTieIndex',0);
        s.stage := 'review';
      else
        perform spielabend.settle(s.code,g || jsonb_build_object('type','manual'),s.factor);
        s.stage := 'result';
      end if;
    end if;
  end if;
  return s;
end;
$$;

-- Keep large images out of answer traffic and distinguish estimate tiebreaks in cache keys.
create or replace function spielabend.media_key(s spielabend.shows) returns text
language sql immutable set search_path = '' as $$
  select case when s.stage='lobby' then s.code||':lobby:'||s.config_revision
    when s.num>0 then s.code||':'||s.num||':'||s.question_no||':'||
      case when coalesce((s.round_data->>'estimateTie')::boolean,false)
        then 'tie:'||(s.round_data->>'tieIndex')||':' else '' end ||
      case when s.stage in ('review','result') then 'answer' when s.stage='live' then 'question' else 'game' end
    else null end
$$;
create or replace function public.show_media(room text, media_key text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare s spielabend.shows; uid uuid := auth.uid(); g jsonb; q jsonb;
begin
  if uid is null then raise exception 'Anmeldung fehlt.'; end if;
  select * into s from spielabend.shows where code=room;
  if not found then return null; end if;
  if uid<>s.owner_id and not exists(select from spielabend.roster where code=room and account=uid)
    and not exists(select from spielabend.officials where code=room and account=uid) then
    raise exception 'Kein Zugriff auf diesen Raum.';
  end if;
  if media_key is distinct from spielabend.media_key(s) then return null; end if;
  g := s.config->'games'->(s.num-1);
  q := g->'questions'->(s.question_no-1);
  if coalesce((s.round_data->>'estimateTie')::boolean,false) then
    q := g->'tieQuestions'->(s.round_data->>'tieIndex')::int;
  end if;
  return jsonb_build_object('key',media_key,
    'plan',case when s.stage='lobby' and uid=s.owner_id then s.config end,
    'image',case when s.stage='lobby' then s.config->'image' else g->'image' end,
    'questionImage',case when s.stage in ('live','review','result') then q->'image' end,
    'answerImage',case when s.stage in ('review','result') then q->'answerImage' end);
end;
$$;
revoke all on function public.show_media(text,text) from public,anon;
grant execute on function public.show_media(text,text) to authenticated;

-- No future questions, solutions, private replies or account IDs in public views.
create or replace function public.show_state(room text, tv boolean, known_revision bigint) returns jsonb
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
  media_key text;
begin
  if uid is null then raise exception 'Anmeldung fehlt.'; end if;
  select * into s from spielabend.shows where code = room;
  if not found then raise exception 'Raum nicht gefunden. Prüfe den Spielcode.'; end if;
  master := s.owner_id = uid and not tv;
  if not tv and not master and not exists(select from spielabend.roster where code = room and account = uid)
    and not exists(select from spielabend.officials where code=room and account=uid) then return null; end if;
  -- Avoid resending the plan and all its images on every heartbeat.
  if known_revision = s.revision then return jsonb_build_object('revision',s.revision); end if;
  revealed := s.stage in ('lineup','live','review','result','standings','final');
  finished := s.stage in ('review','result','standings','final');
  if s.num > 0 then
    game := s.config->'games'->(s.num-1);
    if not master then game := game - 'hostNotes' - 'backup'; end if;
    if game->>'type'='jury' and (game->>'dynamicCandidates')::boolean then
      game := game || jsonb_build_object('candidates',(select jsonb_agg(name order by lower(name))
        from spielabend.roster where code=room) || coalesce(s.config->'hostNames','["Spielleitung", "Spielleitung 2"]'));
    end if;
    q := game->'questions'->(s.question_no-1);
    if (s.round_data->>'estimateTie')::boolean then q := game->'tieQuestions'->(s.round_data->>'tieIndex')::int; end if;
    if not master then game := game - 'tieQuestions'; end if;
    game := (game - 'questions' - 'image') || jsonb_build_object('questionCount',coalesce(jsonb_array_length(game->'questions'),0));
    if q is not null and s.stage in ('live','review','result') then
      game := game || jsonb_build_object('answerFormat',q->'format','question',q->'question','options',q->'options');
      if finished or (master and game->>'type'='buzzer') then
        game := game || jsonb_build_object('answer',q->'answer');
      end if;
    end if;
    if (game->>'hostOnlyQuestion')::boolean and not master then
      game := game - 'question' - 'questionImage' - 'answer' - 'options';
    end if;
  end if;
  if game is not null then
    game := game || jsonb_build_object('hasVideo',coalesce(jsonb_typeof(game->'video')='object',false));
    if not master then game := game - 'audio' - 'video' - 'music'; end if;
  end if;
  if to_regprocedure('spielabend.media_key(spielabend.shows)') is not null then
    execute 'select spielabend.media_key($1)' into media_key using s;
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
    'mediaKey',media_key,'soundtracks',null,
    'code',room,'stage',s.stage,'num',s.num,'revision',s.revision,'players',seats,
    'host',master,'official',exists(select from spielabend.officials where code=room and account=uid),
    'hostNames',s.config->'hostNames',
    'officialName',(select name from spielabend.officials where code=room and account=uid),
    'minBid',coalesce((s.config->>'minBid')::int,0),'maxBid',coalesce((s.config->>'maxBid')::int,99999),
    'freeChip',coalesce((s.config->>'freeChip')::boolean,true),
    'event', (s.round_data - 'votes') || jsonb_build_object(
      'officialVotes',case when finished then s.round_data->'votes' else null end,
      'voted', coalesce(s.round_data->'votes','{}') ? case when master then 'host' else 'official' end,
      'vote',case when not tv then s.round_data->'votes'->case when master then 'host' else 'official' end end,
      'voteCount', (select count(*) from jsonb_object_keys(coalesce(s.round_data->'votes','{}'))),
      'officialConnected',exists(select from spielabend.officials where code=room)),
    'title',s.config->>'title','image',null,
    'startChips',s.config->'chips','count',jsonb_array_length(s.config->'games'),
    'plan',case when master and s.stage in ('intro','standings') then s.config end,'game',game,'factor',s.factor,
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
  selected int;
  leader int;
  leaders int;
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
  if action not in ('join','joinOfficial') and (data->>'stage' is distinct from s.stage or (data->>'num')::int is distinct from s.num) then
    raise exception 'Die Show ist schon weiter. Bitte prüfe den aktuellen Stand.';
  end if;
  if action not in ('join','joinOfficial','bid','answer','buzz','vote') and s.owner_id <> uid then
    raise exception 'Nur für die Spielleitung.'; end if;
  if action='correctResult' and (data->>'revision')::bigint is distinct from s.revision then
    raise exception 'Der Spielstand hat sich geändert. Bitte öffne die Aktion erneut.';
  end if;
  if action='restart' and data ? 'revision' and (data->>'revision')::bigint is distinct from s.revision then
    raise exception 'Der Spielstand hat sich geändert. Bitte öffne die Aktion erneut.';
  end if;
  g := s.config->'games'->(s.num-1);
  if g->>'type'='jury' and (g->>'dynamicCandidates')::boolean then
    g := g || jsonb_build_object('candidates',(select jsonb_agg(name order by lower(name))
      from spielabend.roster where code=room) || coalesce(s.config->'hostNames','["Spielleitung", "Spielleitung 2"]'));
  end if;
  if s.stage='live' and g->>'type'<>'manual' and (data->>'questionNo')::int is distinct from s.question_no then
    raise exception 'Die Frage hat sich geändert.';
  end if;
  if action='joinOfficial' then
    if s.stage<>'lobby' or s.owner_id=uid or exists(select from spielabend.roster where code=room and account=uid)
      then raise exception 'Beitritt als zweite Spielleitung nur in der Lobby mit eigenem Gerät.'; end if;
    if not coalesce((s.config->'hostNames') ? (data->>'name'),false) or
      exists(select from spielabend.officials where code=room and account<>uid) then
      raise exception 'Bitte den Namen der zweiten Spielleitung verwenden; es gibt genau einen zusätzlichen Zugang.'; end if;
    insert into spielabend.officials values(room,uid,data->>'name') on conflict(code,account) do nothing;
  elsif action in ('join','add') then
    if action = 'join' and (s.owner_id = uid or exists(select from spielabend.roster where code = room and account = uid))
      then return room; end if;
    if s.stage <> 'lobby' then raise exception 'Die Show läuft bereits.'; end if;
    if exists(select from spielabend.officials where code=room and account=uid) then
      raise exception 'Die Spielleitung spielt nicht mit.'; end if;
    if s.config->>'playerCount' is not null and (select count(*) from spielabend.roster where code=room)>=(s.config->>'playerCount')::int
      then raise exception 'Alle Spielerplätze sind bereits belegt.'; end if;
    who := btrim(data->>'name');
    if exists(select from jsonb_array_elements_text(s.config->'hostNames') t(host_name) where lower(host_name)=lower(who)) then raise exception 'Die Spielleitung spielt nicht mit.'; end if;
    if coalesce(length(who),0) not between 1 and 32 then raise exception 'Bitte gib einen Namen ein.'; end if;
    if exists(select from spielabend.roster where code = room and lower(name) = lower(who))
      then raise exception 'Dieser Name ist bereits vergeben.'; end if;
    insert into spielabend.roster(code,account,name,chips)
      values(room,case when action = 'join' then uid end,who,(s.config->>'chips')::int);
  elsif action = 'remove' and s.stage = 'lobby' then
    delete from spielabend.roster where code = room and id = (data->>'id')::uuid;
  elsif action = 'configure' and s.stage in ('lobby','intro','standings') then
    if s.stage<>'lobby' and exists(
      select from jsonb_array_elements(s.config->'games') with ordinality t(item,idx)
      where idx<=case when s.stage='intro' then s.num-1 else s.num end
        and item is distinct from data->'plan'->'games'->(idx::int-1)
    ) then raise exception 'Bereits gespielte Spiele bleiben erhalten. Bearbeite die kommenden Spiele.'; end if;
    if s.stage<>'lobby' and jsonb_array_length(data->'plan'->'games')<s.num then
      raise exception 'Der aktuelle Spielplatz muss erhalten bleiben.'; end if;
    perform spielabend.check_plan(data->'plan');
    s.config := data->'plan';
    update spielabend.shows set config=s.config where code=room;
    if s.stage='lobby' then update spielabend.roster set chips = (s.config->>'chips')::int where code = room; end if;
  elsif (action = 'next' and s.stage in ('lobby','standings')) or
        (action = 'restart' and s.stage in ('bet','lineup','live','review','result','standings')) then
    if not exists(select from spielabend.roster where code = room) then raise exception 'Es fehlen noch Spieler.'; end if;
    if s.stage='lobby' and s.config->>'playerCount' is not null and (select count(*) from spielabend.roster where code=room)<>(s.config->>'playerCount')::int
      then raise exception 'Für diesen Spielplan müssen % Spieler beitreten.',s.config->>'playerCount'; end if;
    if action='restart' and s.stage in ('result','standings') then
      update spielabend.roster set points=points-gained,chips=chips+spent where code=room;
    end if;
    if action = 'next' then s.num := s.num+1; end if;
    if s.num > jsonb_array_length(s.config->'games') then raise exception 'Spielplan beendet.'; end if;
    s.stage := 'intro';
    s.starts_at := null;
    s.factor := null;
    s.question_no := 1;
    s.buzzer_id := null;
    s.attempt := 0;
    s.round_data := '{}';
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
      if (amount between coalesce((s.config->>'minBid')::int,0) and least(coalesce((s.config->>'maxBid')::int,99999),case when coalesce((s.config->>'freeChip')::boolean,true) then greatest(1,p.chips) else p.chips end) and trunc(amount)=amount) is not true then
        raise exception 'Dieser Einsatz ist ungültig.'; end if;
      update spielabend.roster set bid=amount where id=p.id;
    elsif s.stage='live' and p.side is not null and p.answered_at is null and
      (not coalesce((s.round_data->>'estimateTie')::boolean,false) or (s.round_data->'tiePool') ? p.id::text) then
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
      when g->>'mode' = 'entrants' then case when pos <= (g->>'size')::int then 'single' end
      when g->>'mode' = 'solo' then case when pos=1 then 'A' else 'B' end
      when pos <= 2*(g->>'size')::int then case when pos%2=1 then 'A' else 'B' end
    end from ranked where r.id=ranked.id;
    s.stage := 'lineup';
  elsif action='nextQuestion' and s.stage='review' and (s.round_data->>'estimatePending')::boolean then
    s.stage := 'live';
    s.starts_at := received + interval '5 seconds';
    select jsonb_agg(id::text) into s.round_data from spielabend.roster where code=room
      and place in (select place from spielabend.roster where code=room and place<=3 group by place having count(*)>1);
    s.round_data := jsonb_build_object('estimateTie',true,'tiePool',s.round_data,'tieIndex',
      coalesce((select (round_data->>'nextTieIndex')::int from spielabend.shows where code=room),0));
    update spielabend.roster set reply=null,answered_at=null,question_place=null where code=room;
  elsif action='score' and s.stage='live' and (g->>'estimatePoints')::boolean then
    s := spielabend.grade_event_estimate(s,g);
  elsif action='resolvePodium' and s.stage='tiebreak' and (g->>'estimatePoints')::boolean then
    if exists(select from spielabend.roster where code=room and
      ((data->'places'->>id::text)::int between 1 and (select count(*) from spielabend.roster where code=room)) is not true)
      then raise exception 'Gib jedem Spieler einen Platz.'; end if;
    if (select count(distinct value) from jsonb_each_text(data->'places'))<>(select count(*) from spielabend.roster where code=room)
      then raise exception 'Jeder Platz muss eindeutig sein.'; end if;
    update spielabend.roster set place=(data->'places'->>id::text)::int where code=room;
    perform spielabend.settle(room,g || jsonb_build_object('type','manual'),s.factor);
    s.stage := 'result';
  elsif (action='play' and s.stage='intro' and g->>'mode'='all') or
        (action='play' and s.stage='lineup' and g->>'mode'<>'all') or
        (action='nextQuestion' and s.stage='review') then
    if action='nextQuestion' then
      s.round_data := '{}';
      s.question_no := s.question_no+1;
      s.attempt := 0;
      update spielabend.roster set reply=null,answered_at=null,question_place=null where code=room;
    elsif g->>'mode'='all' then
      update spielabend.roster set side='single' where code=room;
    else
      update spielabend.roster set side = case when data->'sides'->>id::text in ('A','B','single')
        and case when g->>'mode'='entrants' then data->'sides'->>id::text='single' else data->'sides'->>id::text in ('A','B') end
        then data->'sides'->>id::text end where code=room and bid is not null;
      select count(*) filter(where side='A'),count(*) filter(where side='B') into a,b
        from spielabend.roster where code=room;
      select count(*) into selected from spielabend.roster where code=room and side is not null;
      if (g->>'mode'='entrants' and (selected=0 or selected>(g->>'size')::int)) or
        (g->>'mode'<>'entrants' and (a=0 or b=0 or (g->>'mode'='solo' and a<>1) or
        (g->>'mode'='teams' and greatest(a,b)>(g->>'size')::int)))
        then raise exception 'Prüfe beide Teams und die Anzahl der Plätze.'; end if;
    end if;
    s.stage := 'live';
    s.starts_at := clock_timestamp() + case when g->>'type' in ('manual','jury','objects','laughter') or (g->>'steal')::boolean then interval '0' else interval '5 seconds' end;
  elsif action='vote' and s.stage='live' and g->>'type'='jury' then
    amount := (data->>'value')::numeric;
    if (amount between 0 and jsonb_array_length(g->'candidates')-1 and trunc(amount)=amount) is not true
      then raise exception 'Wähle einen Namen.'; end if;
    if s.owner_id=uid or exists(select from spielabend.officials where code=room and account=uid) then
      if not coalesce((g->>'juryHosts')::boolean,false) then raise exception 'Die Spielleitung stimmt nicht mit ab.'; end if;
      who := case when s.owner_id=uid then 'host' else 'official' end;
      if coalesce(s.round_data->'votes','{}') ? who then raise exception 'Stimme bereits abgegeben.'; end if;
      s.round_data := jsonb_set(s.round_data,'{votes}',coalesce(s.round_data->'votes','{}') || jsonb_build_object(who,amount));
    else
      select * into p from spielabend.roster where code=room and (account=uid or
        (s.owner_id=uid and account is null and id=(data->>'id')::uuid));
      if not found or p.answered_at is not null then raise exception 'Keine weitere Abgabe möglich.'; end if;
      update spielabend.roster set reply=amount,answered_at=received where id=p.id;
    end if;
    if (select count(*) from spielabend.roster where code=room and answered_at is not null)
        + (select count(*) from jsonb_object_keys(coalesce(s.round_data->'votes','{}')))
        = (select count(*) from spielabend.roster where code=room)+(case when coalesce((g->>'juryHosts')::boolean,false) then 2 else 0 end) then
      perform spielabend.grade_question(s,g);
      s.stage := 'review';
    end if;
  elsif action='objectJudge' and s.stage='live' and g->>'type'='objects' then
    selected := coalesce((s.round_data->>'objects')::int,0);
    if selected>=10 or (data->>'step')::int is distinct from selected
      or jsonb_typeof(data->'correct') is distinct from 'boolean' then raise exception 'Dieser Gegenstand wurde bereits gewertet.'; end if;
    update spielabend.roster set hits=hits+case when (data->>'correct')::boolean then 1 else 0 end
      where code=room and side=case when selected<5 then 'A' else 'B' end;
    s.round_data := jsonb_build_object('objects',selected+1);
    if selected=9 then s.stage := 'tiebreak'; end if;
  elsif action in ('laugh','undoLaugh') and s.stage='live' and g->>'type'='laughter' then
    who := data->>'side';
    if who not in ('A','B') or who is null then raise exception 'Wähle ein Team.'; end if;
    selected := coalesce((s.round_data->>who)::int,0);
    if action='undoLaugh' and selected=0 then raise exception 'Kein Lacher zum Zurücknehmen.'; end if;
    s.round_data := s.round_data || jsonb_build_object(who,selected+case when action='laugh' then 1 else -1 end);
  elsif action='completeCounters' and s.stage='live' and g->>'type'='laughter' then
    s.stage := 'tiebreak';
  elsif action='resolveTie' and s.stage='tiebreak' then
    if g->>'type'='jury' and not coalesce((s.round_data->'tiePool') ? (data->>'winner'),false)
      then raise exception 'Nur die Punktgleichen spielen das Stechen.'; end if;
    update spielabend.roster set place=case
      when side='single' and id::text=data->>'winner' then 1
      when side in ('A','B') and side=data->>'winner' then 1 end where code=room and side is not null;
    if not exists(select from spielabend.roster where code=room and place=1) then raise exception 'Wähle einen Gewinner.'; end if;
    perform spielabend.settle(room,g || jsonb_build_object('type','manual'),s.factor);
    s.stage := 'result';
  elsif action='tiePoints' and s.stage='tiebreak' and g->>'type'='jury' then
    if exists(select from spielabend.roster where code=room and (s.round_data->'tiePool') ? id::text
      and (coalesce((data->'scores'->>id::text)::int,-1) between 0 and 99999) is not true)
      then raise exception 'Prüfe die Trefferzahlen.'; end if;
    update spielabend.roster set hits=(data->'scores'->>id::text)::int where code=room and (s.round_data->'tiePool') ? id::text;
  elsif action in ('score','judge','skipQuestion') and s.stage='live' then
    if action='skipQuestion' then
      if g->>'type'<>'buzzer' then raise exception 'Kein Buzzer-Spiel.'; end if;
      s.buzzer_id := null;
    end if;
    if g->>'type' in ('objects','laughter') then raise exception 'Bitte die Spielzähler verwenden.'; end if;
    if received < s.starts_at then raise exception 'Der Countdown läuft noch.'; end if;
    if g->>'mode'<>'all' and not coalesce((g->>'fixed')::boolean,false) then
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
    elsif action<>'skipQuestion' and g->>'type'='buzzer' and (s.buzzer_id is not null or (data->>'attempt')::int is distinct from s.attempt) then
      raise exception 'Bitte bewerte zuerst die Buzzer-Antwort.';
    end if;
    -- After a miss only the other players/sides may buzz again.
    if correct is false and exists (
      select from spielabend.roster r where r.code=room and r.side is not null and r.answered_at is null
        and (r.side='single' or not exists(select from spielabend.roster t
          where t.code=room and t.side=r.side and t.answered_at is not null))
    ) then
      s.stage := 'live';
      if (g->>'steal')::boolean then
        select r.id into s.buzzer_id from spielabend.roster r where r.code=room and r.side is not null
          and r.answered_at is null and (r.side='single' or not exists(select from spielabend.roster t
            where t.code=room and t.side=r.side and t.answered_at is not null)) order by r.id limit 1;
        update spielabend.roster set answered_at=received where id=s.buzzer_id;
      end if;
    else
      if g->>'type'='manual' then
        update spielabend.roster set place=case
          when side<>'single' then case when side=data->>'winner' then 1 else 2 end
          when (g->>'tiered')::boolean then case when data->'places'->>id::text in ('1','2','3')
            then (data->'places'->>id::text)::int end
          when (data->'winners') ? id::text then 1 end
          where code=room and side is not null;
        if (g ? 'maxWinners') and (select count(*) from spielabend.roster where code=room and place=1)>(g->>'maxWinners')::int
          then raise exception 'Zu viele Gewinner ausgewählt.'; end if;
        if not coalesce((g->>'allowNone')::boolean,false) and not exists(select from spielabend.roster where code=room and place=1)
          then raise exception 'Wähle den ersten Platz aus.'; end if;
      else
        perform spielabend.grade_question(s,g);
      end if;
      if g->>'type'='jury' then
        s.stage := 'review';
      elsif g->>'type'<>'manual' and s.question_no < jsonb_array_length(g->'questions') then
        s.stage := 'review';
      elsif (g->>'estimatePoints')::boolean and g ? 'tieQuestions' then
        with ranked as (select id,rank() over(order by hits desc) as pos from spielabend.roster where code=room and side is not null)
        update spielabend.roster r set place=pos from ranked where r.id=ranked.id;
        if exists(select from spielabend.roster where code=room and place<=3 group by place having count(*)>1) then
          s.round_data := jsonb_build_object('estimatePending',true,'nextTieIndex',0);
          s.stage := 'review';
        else perform spielabend.settle(room,g,mult); s.stage := 'result'; end if;
      elsif (g->>'steal')::boolean then
        s.stage := 'review';
      else
        perform spielabend.settle(room,g,mult);
        s.stage := 'result';
      end if;
    end if;
  elsif action='correctResult' and s.stage in ('result','standings') then
    if g->>'mode' in ('teams','solo') and coalesce(data->>'winner','') not in ('','A','B','tie') then
      raise exception 'Wähle ein gültiges Team aus.';
    end if;
    update spielabend.roster set points=points-gained,chips=chips+spent,gained=0,spent=0,
      won=false,place=null where code=room;
    update spielabend.roster set place=case
      when side<>'single' then case when coalesce(data->>'winner','')='' then null
        when data->>'winner'='tie' then 1
        when side=data->>'winner' then 1 else 2 end
      when g ? 'podium' then case when (data->'places'->>id::text) in ('1','2','3')
        then (data->'places'->>id::text)::int end
      when (g->>'tiered')::boolean then case when data->'places'->>id::text in ('1','2','3')
        then (data->'places'->>id::text)::int end
      when (data->'winners') ? id::text then 1 end
      where code=room and side is not null;
    perform spielabend.settle(room,g || jsonb_build_object('type','manual'),s.factor);
  elsif action='undo' and s.stage='result' and g->>'type'='manual' then
    update spielabend.roster set points=points-gained, gained=0, won=false, place=null,
      chips=chips+spent,spent=0 where code=room;
    s.stage := 'live';
  elsif action='standings' and s.stage='result' then
    s.stage := 'standings';
  elsif action='adjust' and s.stage<>'lobby' then
    if ((data->>'chips')::int between 0 and 99999 and (data->>'points')::int between 0 and 999999999)
      is not true then raise exception 'Prüfe Punkte und Chips.'; end if;
    if data ? 'name' and (length(trim(data->>'name')) between 1 and 32) is not true then raise exception 'Prüfe den Namen.'; end if;
    if data ? 'name' and (exists(select from spielabend.roster where code=room and id<>(data->>'id')::uuid and lower(name)=lower(trim(data->>'name')))
      or (s.config->'hostNames') ? trim(data->>'name')) then raise exception 'Dieser Name ist bereits vergeben.'; end if;
    if g->>'type'='jury' and s.stage in ('live','review','tiebreak') and data ? 'name' then
      if exists(select from spielabend.roster where code=room and id=(data->>'id')::uuid and name<>trim(data->>'name'))
        then raise exception 'Namen während der Jury-Abstimmung nicht ändern.'; end if;
    end if;
    update spielabend.roster set name=coalesce(trim(data->>'name'),name),points=(data->>'points')::int,chips=(data->>'chips')::int
      where code=room and id=(data->>'id')::uuid;
  elsif action='finish' and s.stage in ('intro','standings') then
    s.stage := 'final';
  elsif action='skip' and s.stage='intro' then
    s.stage := 'standings';
  else raise exception 'Dieser Schritt ist gerade nicht möglich.'; end if;
  if action='answer' and s.stage='live' and (g->>'estimatePoints')::boolean and not exists(
    select from spielabend.roster where code=room and side is not null and answered_at is null
      and (not coalesce((s.round_data->>'estimateTie')::boolean,false) or (s.round_data->'tiePool') ? id::text)
  ) then s := spielabend.grade_event_estimate(s,g); end if;
  if (g->>'steal')::boolean and s.stage in ('review','result') and action in ('score','judge','skipQuestion') then
    select max(hits) into leader from spielabend.roster where code=room and side is not null;
    select count(distinct coalesce(nullif(side,'single'),id::text)) into leaders from spielabend.roster
      where code=room and side is not null and hits=leader;
    if leader>=coalesce((g->>'target')::int,100000) or
      (s.question_no>=coalesce((g->>'regularCount')::int,jsonb_array_length(g->'questions')) and leaders=1) then
      perform spielabend.settle(room,g,s.factor);
      s.stage := 'result';
    elsif s.question_no>=jsonb_array_length(g->'questions') then s.stage := 'tiebreak';
    else s.stage := 'review'; end if;
  end if;
  if action='nextQuestion' and g->>'type'='jury' and s.question_no>jsonb_array_length(g->'questions') then
    select max(hits) into leader from spielabend.roster where code=room and side is not null;
    select count(*) into leaders from spielabend.roster where code=room and side is not null and hits=leader;
    if leaders=1 then perform spielabend.settle(room,g,s.factor); s.stage := 'result';
    else
      s.stage := 'tiebreak';
      s.round_data := jsonb_build_object('tiePool',(select jsonb_agg(id::text) from spielabend.roster
        where code=room and side is not null and hits=leader));
    end if;
    s.question_no := s.question_no-1;
  end if;
  if s.stage='tiebreak' and g->>'type' in ('objects','laughter') and action in ('objectJudge','completeCounters') then
    if g->>'type'='objects' then
      select hits into a from spielabend.roster where code=room and side='A';
      select hits into b from spielabend.roster where code=room and side='B';
    else a := -coalesce((s.round_data->>'A')::int,0); b := -coalesce((s.round_data->>'B')::int,0); end if;
    if a<>b then
      update spielabend.roster set place=case when side=case when a>b then 'A' else 'B' end then 1 else 2 end
        where code=room and side is not null;
      perform spielabend.settle(room,g,s.factor); s.stage := 'result';
    end if;
  end if;
  update spielabend.shows set stage=s.stage,num=s.num,starts_at=s.starts_at,
    round_data=s.round_data,factor=s.factor,question_no=s.question_no,buzzer_id=s.buzzer_id,attempt=s.attempt,revision=revision+1 where code=room;
  if to_regprocedure('realtime.send(jsonb,text,text,boolean)') is not null then
    perform realtime.send('{}'::jsonb, 'changed', 'show-'||room, false);
  end if;
  return room;
end;
$$;
commit;
