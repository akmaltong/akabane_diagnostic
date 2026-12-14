-- Отметки пройденных точек лечения (игла / прогрев).
-- Запустить один раз в Supabase → SQL Editor.
create table if not exists treatment_points (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid references patients(id) on delete cascade,
  diagnostic_id uuid references diagnostics(id) on delete cascade,
  point_code text not null,          -- например LU5
  kind text,                         -- sedation | tonification
  method text default 'needle',      -- needle | warm
  note text,
  done_at timestamptz default now(),
  created_at timestamptz default now()
);
create index if not exists treatment_points_patient_idx on treatment_points(patient_id, diagnostic_id);

alter table treatment_points enable row level security;
drop policy if exists "treatment_points public select" on treatment_points;
drop policy if exists "treatment_points public insert" on treatment_points;
drop policy if exists "treatment_points public delete" on treatment_points;
create policy "treatment_points public select" on treatment_points for select to anon using (true);
create policy "treatment_points public insert" on treatment_points for insert to anon with check (patient_id is not null and point_code is not null);
create policy "treatment_points public delete" on treatment_points for delete to anon using (true);
