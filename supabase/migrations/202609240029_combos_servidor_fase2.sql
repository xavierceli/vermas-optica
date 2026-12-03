-- ===========================================================================
-- 202609240029_combos_servidor_fase2.sql
-- Fase 2 de Combos (sin lineas en blanco):
--   1. Agrega combo_id, combo_nombre y combo_precio a pedidos_ventas.
--      (crear_venta y editar_venta detectan automaticamente las nuevas columnas.)
--   2. Expone combo_id, combo_nombre y combo_precio al final de
--      vista_pacientes_versionada para que todos los equipos reciban el combo.
-- ===========================================================================
begin;
alter table public.pedidos_ventas
  add column if not exists combo_id text,
  add column if not exists combo_nombre text,
  add column if not exists combo_precio numeric;
do $vista$
begin
  begin
    execute $sql$
      create or replace view public.vista_pacientes_versionada
      with (security_invoker = on) as
      select v.*,
             c.sync_version as sync_version_consulta,
             pv.combo_id,
             pv.combo_nombre,
             pv.combo_precio
      from public.vista_pacientes v
      left join public.consultas_clinicas c on c.id = v.id
      left join public.pedidos_ventas pv on pv.id = v.pedido_id
    $sql$;
  exception when undefined_function or datatype_mismatch or cannot_coerce then
    execute $sql$
      create or replace view public.vista_pacientes_versionada
      with (security_invoker = on) as
      select v.*,
             c.sync_version as sync_version_consulta,
             pv.combo_id,
             pv.combo_nombre,
             pv.combo_precio
      from public.vista_pacientes v
      left join public.consultas_clinicas c on c.id::text = v.id::text
      left join public.pedidos_ventas pv on pv.id::text = v.pedido_id::text
    $sql$;
  end;
end
$vista$;
alter view public.vista_pacientes_versionada set (security_invoker = on);
revoke all on public.vista_pacientes_versionada from public, anon;
grant select on public.vista_pacientes_versionada to authenticated;
commit;