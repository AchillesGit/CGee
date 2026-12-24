-- Answer pictures are withheld until review/result, including from the host's live payload.
-- A distinct reveal key makes browsers fetch the answer picture once after scoring.
create or replace function spielabend.media_key(s spielabend.shows) returns text
language sql immutable set search_path = '' as $$
  select case when s.stage='lobby' then s.code||':lobby:'||s.config_revision
    when s.num>0 then s.code||':'||s.num||':'||s.question_no||':'||
      case when s.stage in ('review','result') then 'answer' when s.stage='live' then 'question' else 'game' end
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
    'questionImage',case when s.stage in ('live','review','result') then q->'image' end,
    'answerImage',case when s.stage in ('review','result') then q->'answerImage' end);
end;
$$;
revoke all on function public.show_media(text,text) from public,anon;
grant execute on function public.show_media(text,text) to authenticated;

-- Refresh connected clients after the new reveal keys become available.
update spielabend.shows set revision=revision+1;
