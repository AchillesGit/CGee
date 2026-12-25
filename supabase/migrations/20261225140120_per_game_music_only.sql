-- Retire global intro/default tracks. Existing explicitly assigned game files stay intact.
update spielabend.shows s set config=(s.config-'soundtracks') || jsonb_build_object('games',(
  select jsonb_agg(case when g->>'music'='custom' and jsonb_typeof(g->'audio')='object' then g
    else g || '{"music":"off","audio":""}'::jsonb end order by n)
  from jsonb_array_elements(s.config->'games') with ordinality t(g,n)
)), revision=revision+1
where s.config ? 'soundtracks' or exists (
  select from jsonb_array_elements(s.config->'games') t(g)
  where coalesce(g->>'music','') not in ('custom','off')
    or (g->>'music'='off' and coalesce(g->>'audio','')<>'')
    or (g->>'music'='custom' and jsonb_typeof(g->'audio') is distinct from 'object')
);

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
    raise exception 'Musik bitte pro Spiel als eigene Audiodatei auswählen oder Keine Musik verwenden.';
  end if;
  for g in select value from jsonb_array_elements(plan->'games') loop
    if (g->>'music'='custom' and jsonb_typeof(g->'audio') is distinct from 'object')
      or not spielabend.check_media(g->'audio','audio') or not spielabend.check_media(g->'video','video')
      or (g ? 'music' and coalesce(g->>'music','') not in ('custom','off'))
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

