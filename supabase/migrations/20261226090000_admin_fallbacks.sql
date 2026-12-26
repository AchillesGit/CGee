-- Admin fallbacks keep automatic grading and normal transitions intact.
begin;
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
  if action in ('correctResult','restart') and (data->>'revision')::bigint is distinct from s.revision then
    raise exception 'Der Spielstand hat sich geändert. Bitte öffne die Aktion erneut.';
  end if;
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
        (action = 'restart' and s.stage in ('bet','lineup','live','review','result','standings')) then
    if not exists(select from spielabend.roster where code = room) then raise exception 'Es fehlen noch Spieler.'; end if;
    if action = 'restart' and s.stage in ('result','standings') then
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
  elsif action='correctResult' and s.stage in ('result','standings') then
    -- Refund only this game's actual settlement, then apply the explicit placements.
    if g->>'mode'<>'all' and coalesce(data->>'winner','') not in ('','A','B','tie') then
      raise exception 'Wähle ein gültiges Team aus.';
    end if;
    update spielabend.roster set points=points-gained,chips=chips+spent,gained=0,spent=0,
      won=false,place=null where code=room;
    update spielabend.roster set place=case
      when side<>'single' then case when coalesce(data->>'winner','')='' then null
        when data->>'winner'='tie' then 1
        when side=data->>'winner' then 1 else 2 end
      when (g->>'tiered')::boolean then case when data->'places'->>id::text in ('1','2','3')
        then (data->'places'->>id::text)::int end
      when (data->'winners') ? id::text then 1 end
      where code=room and side is not null;
    perform spielabend.settle(room,g || '{"type":"manual"}'::jsonb,s.factor);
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
