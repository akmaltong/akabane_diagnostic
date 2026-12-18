-- КАБИНЕТ КЛИЕНТА 2.0. Запустить один раз в Supabase → SQL Editor (целиком, кнопка Run).
-- Безопасно запускать повторно. Ничего не удаляет: старые ссылки кабинетов продолжают работать,
-- данные клиентов остаются как есть. Добавляет:
--   • PIN-код на кабинет (клиент ставит сам, по желанию), 5 ошибок — пауза 15 минут
--   • план курса, домашние задания, итог для клиента, заметку сеанса по 5 направлениям
--   • самочувствие клиента (боль, сон, энергия), заявки на запись из кабинета
--   • подписки на напоминания (выключены, пока вы не включите их в CRM)
-- Перед запуском сделайте копию базы: GitHub → Actions → «Backup database» → Run workflow.

create extension if not exists pgcrypto with schema extensions;

-- 1. Новые поля (пустые у всех существующих клиентов)
alter table public.patients add column if not exists portal_pin_hash text;
alter table public.patients add column if not exists pin_fails integer not null default 0;
alter table public.patients add column if not exists pin_locked_until timestamptz;
alter table public.patients add column if not exists course_plan jsonb;      -- {"total":10,"directions":["head","visceral"],"goal":"..."}
alter table public.patients add column if not exists homework jsonb;         -- [{"text":"...","freq":"каждый день"}]
alter table public.patients add column if not exists client_summary text;    -- итог для клиента, который вы написали
alter table public.patients add column if not exists client_summary_at timestamptz;

alter table public.therapy_sessions add column if not exists direction text; -- head | manual | visceral | lymph | acupressure
alter table public.therapy_sessions add column if not exists details jsonb;  -- {"zones":[],"technique":"","reaction":"","client_note":""}

-- 2. Новые таблицы
create table if not exists public.patient_checkins (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  created_at timestamptz not null default now(),
  pain smallint check (pain between 0 and 10),
  sleep smallint check (sleep between 0 and 10),
  energy smallint check (energy between 0 and 10),
  note text,
  homework_done jsonb
);
create index if not exists patient_checkins_patient_idx on public.patient_checkins(patient_id, created_at desc);

create table if not exists public.booking_requests (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  slot_start timestamptz not null,
  slot_minutes integer not null default 90,
  note text,
  status text not null default 'new',  -- new | accepted | declined | cancelled
  created_at timestamptz not null default now()
);
create index if not exists booking_requests_status_idx on public.booking_requests(status, slot_start);

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.reminder_log (
  appointment_id uuid not null,
  kind text not null,
  sent_at timestamptz not null default now(),
  primary key (appointment_id, kind)
);

create table if not exists public.app_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz default now()
);
insert into public.app_settings(key, value) values
  ('booking',   '{"enabled":false,"days":[1,2,3,4,5,6],"start":"10:00","end":"19:00","step":90,"lead_hours":12,"horizon_days":14,"tz":"Asia/Dushanbe"}'),
  ('reminders', '{"enabled":false,"day_before":true,"hours_before":2}'),
  ('push',      '{}')
on conflict (key) do nothing;

-- Секреты для напоминаний (ключ подписи). Политик нет: видит только сервер (service_role).
create table if not exists public.app_secrets (
  key text primary key,
  value text not null
);

-- 3. Доступ: всё — только вам после входа; клиент — только через функции ниже
alter table public.patient_checkins enable row level security;
alter table public.booking_requests enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.reminder_log enable row level security;
alter table public.app_settings enable row level security;
alter table public.app_secrets enable row level security;
do $$
declare t text;
begin
  foreach t in array array['patient_checkins','booking_requests','push_subscriptions','reminder_log','app_settings'] loop
    execute format('drop policy if exists "%s admin all" on public.%I', t, t);
    execute format('create policy "%s admin all" on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())', t, t);
  end loop;
end $$;

-- 4. Проверка ссылки и PIN (внутренняя, клиенту напрямую не доступна)
create or replace function public.portal_check(p_token text, p_pin text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare p public.patients; left_ int;
begin
  if p_token is null or length(p_token) < 20 then return jsonb_build_object('state','invalid'); end if;
  select * into p from public.patients where access_token = p_token;
  if not found then return jsonb_build_object('state','invalid'); end if;
  if p.portal_pin_hash is null then return jsonb_build_object('state','ok','id',p.id); end if;
  if p.pin_locked_until is not null and p.pin_locked_until > now() then
    return jsonb_build_object('state','locked','until',p.pin_locked_until);
  end if;
  if p_pin is null or p_pin = '' then return jsonb_build_object('state','pin'); end if;
  if extensions.crypt(p_pin, p.portal_pin_hash) = p.portal_pin_hash then
    if p.pin_fails <> 0 then update public.patients set pin_fails = 0, pin_locked_until = null where id = p.id; end if;
    return jsonb_build_object('state','ok','id',p.id);
  end if;
  if p.pin_fails + 1 >= 5 then
    update public.patients set pin_fails = 0, pin_locked_until = now() + interval '15 minutes' where id = p.id;
    return jsonb_build_object('state','locked','until',now() + interval '15 minutes');
  end if;
  update public.patients set pin_fails = p.pin_fails + 1 where id = p.id;
  left_ := 5 - (p.pin_fails + 1);
  return jsonb_build_object('state','wrong','left',left_);
end $$;
revoke all on function public.portal_check(text, text) from public, anon, authenticated;

-- 5. Кабинет: только то, что нужно клиенту (без внутренних заметок специалиста)
create or replace function public.patient_portal_v2(p_token text, p_pin text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c jsonb; pid uuid; p public.patients; bk jsonb; pk jsonb;
begin
  c := public.portal_check(p_token, p_pin);
  if c->>'state' <> 'ok' then return c; end if;
  pid := (c->>'id')::uuid;
  select * into p from public.patients where id = pid;
  select value into bk from public.app_settings where key = 'booking';
  select value into pk from public.app_settings where key = 'push';
  return jsonb_build_object(
    'state', 'ok',
    'patient', jsonb_build_object('full_name', p.full_name, 'has_pin', p.portal_pin_hash is not null),
    'appointments', coalesce((select jsonb_agg(jsonb_build_object('start_at', a.start_at, 'end_at', a.end_at, 'status', a.status) order by a.start_at)
                              from public.appointments a where a.patient_id = pid), '[]'::jsonb),
    'diagnostics', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'created_at', d.created_at, 'result_json', d.result_json) order by d.created_at desc)
                             from public.diagnostics d where d.patient_id = pid), '[]'::jsonb),
    'messages', coalesce((select jsonb_agg(jsonb_build_object('author', m.author, 'message', m.message, 'file_url', m.file_url, 'file_name', m.file_name, 'created_at', m.created_at) order by m.created_at)
                          from public.messages m where m.patient_id = pid), '[]'::jsonb),
    'sessions', coalesce((select jsonb_agg(jsonb_build_object('n', s.session_number, 'date', s.session_date, 'direction', s.direction, 'client_note', s.details->>'client_note') order by s.session_date)
                          from public.therapy_sessions s where s.patient_id = pid), '[]'::jsonb),
    'plan', p.course_plan,
    'homework', p.homework,
    'summary', p.client_summary,
    'summary_at', p.client_summary_at,
    'checkins', coalesce((select jsonb_agg(x order by x->>'created_at') from (
                          select jsonb_build_object('created_at', k.created_at, 'pain', k.pain, 'sleep', k.sleep, 'energy', k.energy, 'homework_done', k.homework_done) x
                          from public.patient_checkins k where k.patient_id = pid order by k.created_at desc limit 60) q), '[]'::jsonb),
    'bookings', coalesce((select jsonb_agg(jsonb_build_object('slot_start', b.slot_start, 'status', b.status) order by b.slot_start)
                          from public.booking_requests b where b.patient_id = pid and b.status = 'new' and b.slot_start > now()), '[]'::jsonb),
    'booking_enabled', coalesce((bk->>'enabled')::boolean, false),
    'push_key', pk->>'public_key'
  );
end $$;

create or replace function public.patient_send_message_v2(p_token text, p_pin text, p_message text,
  p_file_url text default null, p_file_name text default null, p_file_type text default null) returns boolean
language plpgsql security definer set search_path = public as $$
declare c jsonb;
begin
  c := public.portal_check(p_token, p_pin);
  if c->>'state' <> 'ok' then return false; end if;
  if coalesce(length(trim(p_message)), 0) = 0 or length(p_message) > 5000 then return false; end if;
  insert into public.messages(patient_id, author, message, file_url, file_name, file_type)
  values ((c->>'id')::uuid, 'patient', p_message, p_file_url, p_file_name, p_file_type);
  return true;
end $$;

-- PIN ставит или снимает сам клиент (4–6 цифр). Сбросить можно в CRM.
create or replace function public.patient_set_pin(p_token text, p_pin text, p_new_pin text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c jsonb;
begin
  c := public.portal_check(p_token, p_pin);
  if c->>'state' <> 'ok' then return c; end if;
  if p_new_pin is null or p_new_pin = '' then
    update public.patients set portal_pin_hash = null, pin_fails = 0, pin_locked_until = null where id = (c->>'id')::uuid;
    return jsonb_build_object('state','ok','has_pin',false);
  end if;
  if p_new_pin !~ '^[0-9]{4,6}$' then return jsonb_build_object('state','bad_pin'); end if;
  update public.patients set portal_pin_hash = extensions.crypt(p_new_pin, extensions.gen_salt('bf')), pin_fails = 0, pin_locked_until = null
  where id = (c->>'id')::uuid;
  return jsonb_build_object('state','ok','has_pin',true);
end $$;

-- Самочувствие и отметки домашних заданий
create or replace function public.patient_checkin(p_token text, p_pin text, p_pain integer, p_sleep integer, p_energy integer,
  p_note text default null, p_homework_done jsonb default null) returns boolean
language plpgsql security definer set search_path = public as $$
declare c jsonb; pid uuid; last_id uuid;
begin
  c := public.portal_check(p_token, p_pin);
  if c->>'state' <> 'ok' then return false; end if;
  pid := (c->>'id')::uuid;
  if p_pain not between 0 and 10 or p_sleep not between 0 and 10 or p_energy not between 0 and 10 then return false; end if;
  if length(coalesce(p_note, '')) > 2000 then return false; end if;
  -- одна запись в час: повторная отметка в течение часа обновляет предыдущую
  select id into last_id from public.patient_checkins where patient_id = pid and created_at > now() - interval '1 hour' order by created_at desc limit 1;
  if last_id is not null then
    update public.patient_checkins set pain = p_pain, sleep = p_sleep, energy = p_energy, note = p_note, homework_done = p_homework_done where id = last_id;
  else
    insert into public.patient_checkins(patient_id, pain, sleep, energy, note, homework_done) values (pid, p_pain, p_sleep, p_energy, p_note, p_homework_done);
  end if;
  return true;
end $$;

-- Свободное время для записи (по часам работы из настроек, минус занятое в календаре и приёмах)
create or replace function public.booking_free_slots() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare s jsonb; tz text; step int; d date; t time; st timestamptz; res jsonb := '[]'::jsonb;
begin
  select value into s from public.app_settings where key = 'booking';
  if s is null or not coalesce((s->>'enabled')::boolean, false) then return res; end if;
  tz := coalesce(s->>'tz', 'Asia/Dushanbe');
  step := greatest(30, coalesce((s->>'step')::int, 90));
  for d in select generate_series((now() at time zone tz)::date, (now() at time zone tz)::date + coalesce((s->>'horizon_days')::int, 14), interval '1 day')::date loop
    if not (s->'days') @> to_jsonb(extract(isodow from d)::int) then continue; end if;
    t := (s->>'start')::time;
    while t + make_interval(mins => step) <= (s->>'end')::time loop
      st := (d + t) at time zone tz;
      if st > now() + make_interval(hours => coalesce((s->>'lead_hours')::int, 12))
         and not exists (select 1 from public.appointments a where a.status in ('planned','came')
               and a.start_at < st + make_interval(mins => step) and coalesce(a.end_at, a.start_at + interval '60 minutes') > st)
         and not exists (select 1 from public.calendar_events e
               where e.start_at < st + make_interval(mins => step) and coalesce(e.end_at, e.start_at + interval '60 minutes') > st)
         and not exists (select 1 from public.booking_requests b where b.status in ('new','accepted')
               and b.slot_start < st + make_interval(mins => step) and b.slot_start + make_interval(mins => b.slot_minutes) > st)
      then res := res || to_jsonb(st); end if;
      t := t + make_interval(mins => step);
      exit when t < (s->>'start')::time; -- переход через полночь
    end loop;
  end loop;
  return res;
end $$;
revoke all on function public.booking_free_slots() from public, anon;
grant execute on function public.booking_free_slots() to authenticated;

create or replace function public.patient_slots(p_token text, p_pin text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c jsonb;
begin
  c := public.portal_check(p_token, p_pin);
  if c->>'state' <> 'ok' then return '[]'::jsonb; end if;
  return public.booking_free_slots();
end $$;

create or replace function public.patient_book(p_token text, p_pin text, p_slot timestamptz, p_note text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c jsonb; pid uuid; s jsonb; tz text;
begin
  c := public.portal_check(p_token, p_pin);
  if c->>'state' <> 'ok' then return c; end if;
  pid := (c->>'id')::uuid;
  if not (public.booking_free_slots() @> jsonb_build_array(to_jsonb(p_slot))) then return jsonb_build_object('state','taken'); end if;
  if (select count(*) from public.booking_requests where patient_id = pid and status = 'new' and slot_start > now()) >= 3 then
    return jsonb_build_object('state','too_many');
  end if;
  select value into s from public.app_settings where key = 'booking';
  tz := coalesce(s->>'tz', 'Asia/Dushanbe');
  insert into public.booking_requests(patient_id, slot_start, slot_minutes, note)
  values (pid, p_slot, greatest(30, coalesce((s->>'step')::int, 90)), left(p_note, 1000));
  insert into public.messages(patient_id, author, message)
  values (pid, 'patient', '📅 Заявка на запись: ' || to_char(p_slot at time zone tz, 'DD.MM.YYYY HH24:MI')
          || coalesce(nullif(' — ' || left(trim(coalesce(p_note, '')), 500), ' — '), ''));
  return jsonb_build_object('state','ok');
end $$;

-- Подписка на напоминания (клиент сам включает в кабинете)
create or replace function public.patient_push_subscribe(p_token text, p_pin text, p_endpoint text, p_p256dh text, p_auth text) returns boolean
language plpgsql security definer set search_path = public as $$
declare c jsonb; pid uuid;
begin
  c := public.portal_check(p_token, p_pin);
  if c->>'state' <> 'ok' then return false; end if;
  pid := (c->>'id')::uuid;
  if p_endpoint !~ '^https://' or length(p_endpoint) > 1000 or length(p_p256dh) > 200 or length(p_auth) > 100 then return false; end if;
  if (select count(*) from public.push_subscriptions where patient_id = pid and endpoint <> p_endpoint) >= 5 then return false; end if;
  insert into public.push_subscriptions(patient_id, endpoint, p256dh, auth) values (pid, p_endpoint, p_p256dh, p_auth)
  on conflict (endpoint) do update set patient_id = excluded.patient_id, p256dh = excluded.p256dh, auth = excluded.auth;
  return true;
end $$;

create or replace function public.patient_push_unsubscribe(p_token text, p_pin text, p_endpoint text) returns boolean
language plpgsql security definer set search_path = public as $$
declare c jsonb;
begin
  c := public.portal_check(p_token, p_pin);
  if c->>'state' <> 'ok' then return false; end if;
  delete from public.push_subscriptions where endpoint = p_endpoint and patient_id = (c->>'id')::uuid;
  return true;
end $$;

-- 6. Старые функции: работают как раньше, но если клиент поставил PIN — только через новый кабинет
create or replace function public.patient_portal(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare p public.patients;
begin
  if p_token is null or length(p_token) < 20 then return null; end if;
  select * into p from public.patients where access_token = p_token;
  if not found or p.portal_pin_hash is not null then return null; end if;
  return jsonb_build_object(
    'patient', jsonb_build_object('id', p.id, 'full_name', p.full_name, 'phone', p.phone),
    'appointments', coalesce((select jsonb_agg(jsonb_build_object('start_at', a.start_at, 'status', a.status) order by a.start_at)
                              from public.appointments a where a.patient_id = p.id), '[]'::jsonb),
    'diagnostics', coalesce((select jsonb_agg(to_jsonb(d) order by d.created_at desc)
                             from public.diagnostics d where d.patient_id = p.id), '[]'::jsonb),
    'messages', coalesce((select jsonb_agg(to_jsonb(m) order by m.created_at)
                          from public.messages m where m.patient_id = p.id), '[]'::jsonb)
  );
end $$;

create or replace function public.patient_send_message(p_token text, p_message text,
  p_file_url text default null, p_file_name text default null, p_file_type text default null) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  return public.patient_send_message_v2(p_token, null, p_message, p_file_url, p_file_name, p_file_type);
end $$;

-- 7. Права на функции
do $$
declare f text;
begin
  foreach f in array array[
    'public.patient_portal_v2(text, text)',
    'public.patient_send_message_v2(text, text, text, text, text, text)',
    'public.patient_set_pin(text, text, text)',
    'public.patient_checkin(text, text, integer, integer, integer, text, jsonb)',
    'public.patient_slots(text, text)',
    'public.patient_book(text, text, timestamptz, text)',
    'public.patient_push_subscribe(text, text, text, text, text)',
    'public.patient_push_unsubscribe(text, text, text)',
    'public.patient_portal(text)',
    'public.patient_send_message(text, text, text, text, text)'
  ] loop
    execute format('revoke all on function %s from public', f);
    execute format('grant execute on function %s to anon, authenticated', f);
  end loop;
end $$;

-- 8. Мгновенное появление заявок и самочувствия в CRM (если включён Realtime)
do $$
declare t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['booking_requests','patient_checkins'] loop
      if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end $$;

-- Проверка: должно показать 1 строку с числами
select (select count(*) from public.patients) as patients,
       (select count(*) from public.patients where access_token is not null) as with_link,
       (select count(*) from public.app_settings) as settings;
