-- Закрытая библиотека книг: читать могут только вошедшие специалисты (админы).
-- Выполнить один раз в Supabase → SQL Editor.
insert into storage.buckets (id, name, public) values ('library', 'library', false)
  on conflict (id) do update set public = false;
drop policy if exists "library admin read" on storage.objects;
create policy "library admin read" on storage.objects for select to authenticated
  using (bucket_id = 'library' and public.is_admin() and name not like '\_upload/%');
-- Проверка: должна быть одна строка с library и public = false
select id, public from storage.buckets where id = 'library';
