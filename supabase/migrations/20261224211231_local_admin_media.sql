-- Only small media descriptors are shared. Files remain in the admin browser's IndexedDB.
alter table spielabend.shows add column if not exists config_revision bigint not null default 1;
create or replace function spielabend.bump_config_revision() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.config is distinct from old.config then new.config_revision := old.config_revision + 1; end if;
  return new;
end;
$$;
drop trigger if exists show_config_revision on spielabend.shows;
create trigger show_config_revision before update of config on spielabend.shows
for each row execute function spielabend.bump_config_revision();

-- Remove retired YouTube defaults. Keep already selected local audio descriptors.
update spielabend.shows set config=jsonb_set(config,'{soundtracks}',jsonb_build_object(
  'intro',case when jsonb_typeof(config->'soundtracks'->'intro')='object' then config->'soundtracks'->'intro' else '""'::jsonb end,
  'game',case when jsonb_typeof(config->'soundtracks'->'game')='object' then config->'soundtracks'->'game' else '""'::jsonb end
)),revision=revision+1
where jsonb_typeof(config->'soundtracks'->'intro')='string' and config->'soundtracks'->>'intro'<>''
   or jsonb_typeof(config->'soundtracks'->'game')='string' and config->'soundtracks'->>'game'<>'';

create or replace function spielabend.check_media(ref jsonb, kind text) returns boolean
language plpgsql immutable set search_path = '' as $$
begin
  if ref is null or ref in ('null'::jsonb,'""'::jsonb) then return true; end if;
  if jsonb_typeof(ref)<>'object' then return false; end if;
  return coalesce(
    ref->>'kind'=kind and (ref->>'id') ~ '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$'
    and jsonb_typeof(ref->'name')='string' and length(ref->>'name') between 1 and 200
    and case when jsonb_typeof(ref->'size')='number' then (ref->>'size')::numeric between 1 and
      case when kind='video' then 209715200 else 31457280 end else false end
    and not exists(select from jsonb_object_keys(ref) t(k) where k not in ('id','kind','name','size')),
    false);
end;
$$;

create or replace function spielabend.media_key(s spielabend.shows) returns text
language sql immutable set search_path = '' as $$
  select case when s.stage='lobby' then s.code||':lobby:'||s.config_revision
    when s.num>0 then s.code||':'||s.num||':'||s.question_no||':'||
      case when s.stage in ('live','review','result') then 'question' else 'game' end
    else null end
$$;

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
  if plan ? 'soundtracks' then
    if jsonb_typeof(plan->'soundtracks') <> 'object' then raise exception 'Prüfe die lokalen Audiodateien.'; end if;
    if exists(select from jsonb_each(plan->'soundtracks') t(k,v)
      where k not in ('intro','game') or not spielabend.check_media(v,'audio')) then
      raise exception 'Prüfe die lokalen Audiodateien.';
    end if;
  end if;
  for g in select value from jsonb_array_elements(plan->'games') loop
    if not spielabend.check_media(g->'audio','audio') or not spielabend.check_media(g->'video','video')
      or (g ? 'music' and coalesce(g->>'music','') not in ('default','custom','off'))
      or (coalesce(g->'video','null'::jsonb) not in ('null'::jsonb,'""'::jsonb) and g->>'type'<>'manual') then
      raise exception 'Prüfe die lokalen Medien und den Spieltyp.';
    end if;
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
    game := (game - 'questions' - 'image') || jsonb_build_object('questionCount',coalesce(jsonb_array_length(game->'questions'),0));
    if q is not null and s.stage in ('live','review','result') then
      game := game || jsonb_build_object('question',q->'question','options',q->'options');
      if finished or (master and game->>'type'='buzzer') then
        game := game || jsonb_build_object('answer',q->'answer');
      end if;
    end if;
  end if;
  if game is not null then
    game := game || jsonb_build_object('hasVideo',coalesce(jsonb_typeof(game->'video')='object',false));
    if not master then game := game - 'audio' - 'video' - 'music'; end if;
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
    'mediaKey',spielabend.media_key(s),'soundtracks',case when master then s.config->'soundtracks' end,
    'host',master,'title',s.config->>'title','image',null,
    'startChips',s.config->'chips','count',jsonb_array_length(s.config->'games'),
    'plan',null,'game',game,'factor',s.factor,
    'prizes',case when s.stage='final' then s.config->'prizes' end,
    'questionNo',s.question_no,'buzzerId',s.buzzer_id,'attempt',s.attempt,
    'start', extract(epoch from s.starts_at)*1000, 'now',extract(epoch from clock_timestamp())*1000
  );
end;
$$;


-- A separate read fetches images once per question, or the host's plan once per edit.
create or replace function public.show_media(room text, media_key text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare s spielabend.shows; uid uuid := auth.uid(); g jsonb; q jsonb;
begin
  if uid is null then raise exception 'Anmeldung fehlt.'; end if;
  select * into s from spielabend.shows where code=room;
  if not found then return null; end if;
  if uid<>s.owner_id and not exists(select from spielabend.roster where code=room and account=uid) then
    raise exception 'Kein Zugriff auf diesen Raum.';
  end if;
  if media_key is distinct from spielabend.media_key(s) then return null; end if;
  g := s.config->'games'->(s.num-1);
  q := g->'questions'->(s.question_no-1);
  return jsonb_build_object('key',media_key,
    'plan',case when s.stage='lobby' and uid=s.owner_id then s.config end,
    'image',case when s.stage='lobby' then s.config->'image' else g->'image' end,
    'questionImage',case when s.stage in ('live','review','result') then q->'image' end);
end;
$$;
revoke all on function public.show_media(text,text) from public,anon;
grant execute on function public.show_media(text,text) to authenticated;
