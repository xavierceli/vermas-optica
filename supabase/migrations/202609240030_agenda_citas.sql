-- ===========================================================================
-- 202609240030_agenda_citas.sql
-- Etapa 4: Tabla de Agenda de Citas sincronizada entre equipos (sin lineas en blanco).
-- ===========================================================================
begin;
create table if not exists public.citas_agenda (
  id uuid primary key default extensions.gen_random_uuid(),
  fecha date not null,
  hora text not null,
  paciente_nombre text not null,
  telefono text not null default '',
  cedula text not null default '',
  motivo text not null default 'Examen visual',
  estado text not null default 'Pendiente',
  notas text not null default '',
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_citas_agenda_fecha on public.citas_agenda (fecha, hora);
alter table public.citas_agenda enable row level security;
drop policy if exists "citas_agenda_select_auth" on public.citas_agenda;
drop policy if exists "citas_agenda_insert_auth" on public.citas_agenda;
drop policy if exists "citas_agenda_update_auth" on public.citas_agenda;
drop policy if exists "citas_agenda_delete_auth" on public.citas_agenda;
create policy "citas_agenda_select_auth" on public.citas_agenda for select to authenticated using (true);
create policy "citas_agenda_insert_auth" on public.citas_agenda for insert to authenticated with check (true);
create policy "citas_agenda_update_auth" on public.citas_agenda for update to authenticated using (true) with check (true);
create policy "citas_agenda_delete_auth" on public.citas_agenda for delete to authenticated using (true);
revoke all on public.citas_agenda from public, anon;
grant select, insert, update, delete on public.citas_agenda to authenticated;
commit;