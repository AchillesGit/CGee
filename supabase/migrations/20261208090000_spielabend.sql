begin;

create schema spielabend;
revoke all on schema spielabend from public, anon, authenticated;

create table spielabend.rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  host_id uuid not null
);

create table spielabend.players (
  room_id uuid not null references spielabend.rooms(id) on delete cascade,
  user_id uuid not null,
  name text not null,
  chips integer not null default 100 check (chips between 0 and 100),
  points integer not null default 0,
  primary key (room_id, user_id)
);
create unique index spielabend_player_name on spielabend.players (room_id, lower(name));

create table spielabend.rounds (
  room_id uuid not null references spielabend.rooms(id) on delete cascade,
  number integer not null,
  question text not null,
  answer numeric not null,
  status text not null default 'open' check (status in ('open', 'revealed', 'scored')),
  primary key (room_id, number)
);

create table spielabend.submissions (
  room_id uuid not null,
  round_number integer not null,
  user_id uuid not null,
  stake integer not null check (stake between 0 and 100),
  guess numeric,
  multiplier integer,
  primary key (room_id, round_number, user_id),
  foreign key (room_id, round_number) references spielabend.rounds(room_id, number) on delete cascade,
  foreign key (room_id, user_id) references spielabend.players(room_id, user_id) on delete cascade
);

alter table spielabend.rooms enable row level security;
alter table spielabend.players enable row level security;
alter table spielabend.rounds enable row level security;
alter table spielabend.submissions enable row level security;

-- Serializing writes per room keeps the roster, wagers and scoring in sync.
create function spielabend.lock_room(room_code text) returns spielabend.rooms
language plpgsql set search_path = '' as $$
declare room spielabend.rooms;
begin
  select * into room from spielabend.rooms where code = upper(btrim(room_code)) for update;
  if room.id is null then raise exception 'Spielraum nicht gefunden.'; end if;
  return room;
end;
$$;

create function public.spielabend_create_room() returns text
language plpgsql security definer set search_path = '' as $$
declare new_code text;
begin
  if auth.uid() is null then raise exception 'Melde dich zuerst an.'; end if;
  loop
    insert into spielabend.rooms (code, host_id)
    values (upper(left(replace(gen_random_uuid()::text, '-', ''), 8)), auth.uid())
    on conflict (code) do nothing returning code into new_code;
    exit when new_code is not null;
  end loop;
  return new_code;
end;
$$;

create function public.spielabend_join(room_code text, player_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare room spielabend.rooms;
begin
  if auth.uid() is null then raise exception 'Melde dich zuerst an.'; end if;
  room := spielabend.lock_room(room_code);
  if room.host_id = auth.uid() or exists (
    select 1 from spielabend.players where room_id = room.id and user_id = auth.uid()
  ) then return; end if;
  if exists (select 1 from spielabend.rounds where room_id = room.id) then
    raise exception 'Der Spielabend hat schon begonnen.';
  end if;
  if player_name is null or char_length(btrim(player_name)) not between 1 and 40 then
    raise exception 'Gib einen Namen mit 1 bis 40 Zeichen ein.';
  end if;
  insert into spielabend.players (room_id, user_id, name) values (room.id, auth.uid(), btrim(player_name))
  on conflict do nothing;
  if not found then raise exception 'Dieser Name ist im Raum schon vergeben.'; end if;
end;
$$;

create function public.spielabend_start_round(room_code text, next_round integer, question_text text, correct_answer numeric)
returns void language plpgsql security definer set search_path = '' as $$
declare
  room spielabend.rooms;
  last_round spielabend.rounds;
begin
  room := spielabend.lock_room(room_code);
  if room.host_id is distinct from auth.uid() then raise exception 'Nur die Spielleitung kann starten.'; end if;
  select * into last_round from spielabend.rounds where room_id = room.id order by number desc limit 1;
  if next_round = last_round.number and last_round.question = btrim(question_text) and last_round.answer = correct_answer then
    return;
  end if;
  if next_round is distinct from (coalesce(last_round.number, 0) + 1)
    or last_round.status in ('open', 'revealed') then
    raise exception 'Es läuft bereits eine Runde.';
  end if;
  if not exists (select 1 from spielabend.players where room_id = room.id) then
    raise exception 'Mindestens eine Person muss beitreten.';
  end if;
  if question_text is null or char_length(btrim(question_text)) not between 1 and 500
    or correct_answer is null or correct_answer not between -1000000000000 and 1000000000000 then
    raise exception 'Gib eine Frage und eine gültige Lösung ein.';
  end if;
  insert into spielabend.rounds (room_id, number, question, answer)
  values (room.id, next_round, btrim(question_text), correct_answer);
end;
$$;

create function public.spielabend_submit(room_code text, round_number integer, chips_staked integer, estimate numeric)
returns void language plpgsql security definer set search_path = '' as $$
declare
  room spielabend.rooms;
  player spielabend.players;
  previous spielabend.submissions;
begin
  room := spielabend.lock_room(room_code);
  select * into player from spielabend.players where room_id = room.id and user_id = auth.uid();
  if player.user_id is null then raise exception 'Tritt dem Spielraum zuerst bei.'; end if;
  select s.* into previous from spielabend.submissions s
  where s.room_id = room.id and s.round_number = spielabend_submit.round_number and s.user_id = auth.uid();
  if previous.user_id is not null then
    if previous.stake = chips_staked and previous.guess = estimate then return; end if;
    raise exception 'Für diese Runde ist bereits eine Abgabe gespeichert.';
  end if;
  if not exists (
    select 1 from spielabend.rounds where room_id = room.id and number = round_number and status = 'open'
  ) then raise exception 'Die Runde ist geschlossen.'; end if;
  if chips_staked is null or chips_staked not between 0 and player.chips then
    raise exception 'Der Einsatz muss zwischen 0 und deinem Chipguthaben liegen.';
  end if;
  if estimate is null or estimate not between -1000000000000 and 1000000000000 then
    raise exception 'Gib eine gültige Schätzung ein.';
  end if;

  insert into spielabend.submissions values (room.id, round_number, auth.uid(), chips_staked, estimate, null);
  update spielabend.players set chips = chips - chips_staked where room_id = room.id and user_id = auth.uid();
  if (select count(*) from spielabend.submissions s where s.room_id = room.id and s.round_number = spielabend_submit.round_number)
    = (select count(*) from spielabend.players where room_id = room.id) then
    update spielabend.rounds set status = 'revealed' where room_id = room.id and number = round_number;
  end if;
end;
$$;

create function public.spielabend_pass_missing(room_code text, round_number integer)
returns void language plpgsql security definer set search_path = '' as $$
declare room spielabend.rooms;
begin
  room := spielabend.lock_room(room_code);
  if room.host_id is distinct from auth.uid() then raise exception 'Das kann nur die Spielleitung.'; end if;
  update spielabend.rounds set status = 'revealed' where room_id = room.id and number = round_number and status = 'open';
  if not found then return; end if;
  insert into spielabend.submissions (room_id, round_number, user_id, stake)
  select room.id, round_number, user_id, 0 from spielabend.players where room_id = room.id
  on conflict on constraint submissions_pkey do nothing;
end;
$$;

create function public.spielabend_score(room_code text, round_number integer)
returns void language plpgsql security definer set search_path = '' as $$
declare
  room spielabend.rooms;
  current_round spielabend.rounds;
  best_distance numeric;
begin
  room := spielabend.lock_room(room_code);
  if room.host_id is distinct from auth.uid() then raise exception 'Nur die Spielleitung kann auswerten.'; end if;
  select * into current_round from spielabend.rounds where room_id = room.id and number = round_number;
  if current_round.status = 'scored' then return; end if;
  if current_round.status is distinct from 'revealed' then raise exception 'Die Einsätze sind noch verdeckt.'; end if;

  select min(abs(s.guess - current_round.answer)) into best_distance from spielabend.submissions s
  where s.room_id = room.id and s.round_number = spielabend_score.round_number;
  update spielabend.submissions s
  set multiplier = case when abs(s.guess - current_round.answer) = best_distance then 5 else 0 end
  where s.room_id = room.id and s.round_number = spielabend_score.round_number;
  update spielabend.players p set points = p.points + s.stake * s.multiplier
  from spielabend.submissions s
  where s.room_id = room.id and s.round_number = spielabend_score.round_number
    and p.room_id = s.room_id and p.user_id = s.user_id;
  update spielabend.rounds set status = 'scored' where room_id = room.id and number = round_number;
end;
$$;

create function public.spielabend_state(room_code text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  room spielabend.rooms;
  me spielabend.players;
  current_round spielabend.rounds;
  is_host boolean;
begin
  select * into room from spielabend.rooms where code = upper(btrim(room_code));
  if room.id is null or auth.uid() is null then return null; end if;
  is_host := room.host_id = auth.uid();
  select * into me from spielabend.players where room_id = room.id and user_id = auth.uid();
  if not is_host and me.user_id is null then return null; end if;
  select * into current_round from spielabend.rounds where room_id = room.id order by number desc limit 1;

  return jsonb_build_object(
    'code', room.code,
    'host', is_host,
    'me', case when not is_host then jsonb_build_object('name', me.name, 'chips', me.chips, 'points', me.points) end,
    'round', case when current_round.number is not null then jsonb_build_object(
      'number', current_round.number,
      'question', current_round.question,
      'status', current_round.status,
      'answer', case when current_round.status = 'scored' then current_round.answer end
    ) end,
    'players', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'name', p.name,
        'points', p.points,
        'mine', p.user_id = auth.uid(),
        'submitted', s.user_id is not null,
        'stake', case when current_round.status <> 'open' or p.user_id = auth.uid() then s.stake end,
        'guess', case when current_round.status <> 'open' or p.user_id = auth.uid() then s.guess end,
        'round_points', case when current_round.status = 'scored' then s.stake * s.multiplier end,
        'multiplier', case when current_round.status = 'scored' then s.multiplier end
      ) order by p.points desc, lower(p.name)), '[]'::jsonb)
      from spielabend.players p left join spielabend.submissions s
        on s.room_id = p.room_id and s.user_id = p.user_id and s.round_number = current_round.number
      where p.room_id = room.id
    )
  );
end;
$$;

revoke execute on function public.spielabend_create_room(), public.spielabend_join(text, text),
  public.spielabend_start_round(text, integer, text, numeric), public.spielabend_submit(text, integer, integer, numeric),
  public.spielabend_pass_missing(text, integer), public.spielabend_score(text, integer), public.spielabend_state(text)
  from public, anon, authenticated;
grant execute on function public.spielabend_create_room(), public.spielabend_join(text, text),
  public.spielabend_start_round(text, integer, text, numeric), public.spielabend_submit(text, integer, integer, numeric),
  public.spielabend_pass_missing(text, integer), public.spielabend_score(text, integer), public.spielabend_state(text)
  to authenticated;

commit;
