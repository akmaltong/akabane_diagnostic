-- ШАГ 1 из 2. Запустить один раз в Supabase → SQL Editor,
-- ПОСЛЕ того как в Authentication → Users создан ваш пользователь (email + пароль).
-- Ничего не ломает: старый доступ пока остаётся, добавляется вход и ссылки с ключом.

-- 1. Кто считается администратором (только вы)
create table if not exists public.app_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz default now()
);
alter table public.app_admins enable row level security;
insert into public.app_admins(user_id) select id from auth.users on conflict do nothing;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.app_admins where user_id = auth.uid());
$$;
grant execute on function public.is_admin() to anon, authenticated;

-- 2. После входа администратору доступно всё
do $$
declare t text;
begin
  foreach t in array array['patients','diagnostics','messages','therapy_sessions','payments','appointments','treatment_points'] loop
    if to_regclass('public.' || t) is not null then
      execute format('drop policy if exists "%s admin all" on public.%I', t, t);
      execute format('create policy "%s admin all" on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())', t, t);
    end if;
  end loop;
end $$;

-- 3. Личный ключ в ссылке пациента вместо номера записи
alter table public.patients add column if not exists access_token text;
update public.patients set access_token = replace(gen_random_uuid()::text, '-', '') where access_token is null;
alter table public.patients alter column access_token set default replace(gen_random_uuid()::text, '-', '');
create unique index if not exists patients_access_token_idx on public.patients(access_token);

-- 4. Кабинет пациента получает только свои данные и только по ключу
create or replace function public.patient_portal(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare p public.patients;
begin
  if p_token is null or length(p_token) < 20 then return null; end if;
  select * into p from public.patients where access_token = p_token;
  if not found then return null; end if;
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
declare pid uuid;
begin
  if p_token is null or length(p_token) < 20 then return false; end if;
  select id into pid from public.patients where access_token = p_token;
  if pid is null then return false; end if;
  if coalesce(length(trim(p_message)), 0) = 0 or length(p_message) > 5000 then return false; end if;
  insert into public.messages(patient_id, author, message, file_url, file_name, file_type)
  values (pid, 'patient', p_message, p_file_url, p_file_name, p_file_type);
  return true;
end $$;

revoke all on function public.patient_portal(text) from public;
revoke all on function public.patient_send_message(text, text, text, text, text) from public;
grant execute on function public.patient_portal(text) to anon, authenticated;
grant execute on function public.patient_send_message(text, text, text, text, text) to anon, authenticated;

-- 5. События календаря хранятся в базе, а не в открытом файле на GitHub
create table if not exists public.calendar_events (
  id text primary key,
  title text not null,
  start_at timestamptz not null,
  end_at timestamptz,
  source text not null default 'ical',
  updated_at timestamptz default now()
);
alter table public.calendar_events enable row level security;
drop policy if exists "calendar_events admin select" on public.calendar_events;
create policy "calendar_events admin select" on public.calendar_events for select to authenticated using (public.is_admin());

create or replace function public.replace_calendar_events(p_events jsonb, p_from timestamptz, p_to timestamptz) returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  delete from public.calendar_events where source = 'ical' and start_at >= p_from and start_at < p_to;
  insert into public.calendar_events(id, title, start_at, end_at, source, updated_at)
  select e->>'id', e->>'title', (e->>'start')::timestamptz, (e->>'end')::timestamptz, coalesce(e->>'source', 'ical'), now()
  from jsonb_array_elements(p_events) e
  on conflict (id) do update set title = excluded.title, start_at = excluded.start_at, end_at = excluded.end_at,
    source = excluded.source, updated_at = now();
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.replace_calendar_events(jsonb, timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.replace_calendar_events(jsonb, timestamptz, timestamptz) to service_role;

-- Проверка: должна быть 1 строка — ваш пользователь
select count(*) as admins from public.app_admins;
