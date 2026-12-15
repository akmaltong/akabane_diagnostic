-- ШАГ 2 из 2. Запустить, когда вход в CRM работает и кабинет пациента открывается по новой ссылке.
-- Закрывает старый открытый доступ: без входа читать и менять базу больше нельзя.

do $$
declare r record;
begin
  -- все старые политики «для всех» на таблицах пациентов
  for r in select policyname, tablename from pg_policies
           where schemaname = 'public'
             and tablename in ('patients','diagnostics','messages','therapy_sessions','payments','appointments','treatment_points')
             and ('anon' = any(roles) or 'public' = any(roles))
  loop
    execute format('drop policy if exists %I on public.%I', r.policyname, r.tablename);
  end loop;

  -- файлы чата: пациент может только загрузить файл в свою папку, остальное — только вы
  for r in select policyname from pg_policies
           where schemaname = 'storage' and tablename = 'objects'
             and ('anon' = any(roles) or 'public' = any(roles))
  loop
    execute format('drop policy if exists %I on storage.objects', r.policyname);
  end loop;
end $$;

drop policy if exists "chat-files patient upload" on storage.objects;
create policy "chat-files patient upload" on storage.objects for insert to anon
  with check (bucket_id = 'chat-files' and name like 'patient/%');
drop policy if exists "chat-files admin all" on storage.objects;
create policy "chat-files admin all" on storage.objects for all to authenticated
  using (bucket_id = 'chat-files' and public.is_admin()) with check (bucket_id = 'chat-files' and public.is_admin());

-- Проверка: у anon должна остаться только загрузка файлов пациентом
select schemaname, tablename, policyname, roles, cmd from pg_policies
where 'anon' = any(roles) or 'public' = any(roles) order by 1, 2;
