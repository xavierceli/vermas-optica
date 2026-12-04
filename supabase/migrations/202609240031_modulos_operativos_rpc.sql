-- ===========================================================================
-- 202609240031_modulos_operativos_rpc.sql (sin lineas en blanco, idempotente)
-- Endurece RLS de citas_agenda (solo lectura directa, escrituras por RPC) y
-- versiona tablas y funciones RPC de Agenda, Caja, Proveedores de Laboratorio,
-- Tutor/Antecedentes, Detalle de Montaje y Pruebas Visuales Digitales.
-- ===========================================================================
begin;
-- 1) Endurecer citas_agenda (creada en 0030) para cumplir arquitectura solo-RPC
alter table public.citas_agenda enable row level security;
drop policy if exists "citas_agenda_insert_auth" on public.citas_agenda;
drop policy if exists "citas_agenda_update_auth" on public.citas_agenda;
drop policy if exists "citas_agenda_delete_auth" on public.citas_agenda;
drop policy if exists "citas_agenda_select_auth" on public.citas_agenda;
drop policy if exists citas_agenda_lectura_autenticados on public.citas_agenda;
create policy citas_agenda_lectura_autenticados on public.citas_agenda for select to authenticated using (true);
revoke all on public.citas_agenda from public, anon, authenticated;
grant select on public.citas_agenda to authenticated;
create or replace function public.agendar_cita(
  p_id uuid default null,
  p_fecha date default current_date,
  p_hora text default '10:00',
  p_paciente_nombre text default '',
  p_telefono text default '',
  p_cedula text default '',
  p_motivo text default 'Examen visual',
  p_notas text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $function$
declare
  v_usuario uuid := auth.uid();
  v_id uuid := coalesce(p_id, extensions.gen_random_uuid());
  v_nombre text := btrim(coalesce(p_paciente_nombre, ''));
  v_fila public.citas_agenda;
begin
  if v_usuario is null then
    raise exception 'Autenticación requerida.' using errcode = '42501';
  end if;
  if v_nombre = '' then
    raise exception 'El nombre del paciente es obligatorio para agendar.' using errcode = '22023';
  end if;
  insert into public.citas_agenda as c (
    id, fecha, hora, paciente_nombre, telefono, cedula, motivo, estado, notas, created_by, created_at, updated_at
  ) values (
    v_id,
    coalesce(p_fecha, current_date),
    coalesce(nullif(btrim(p_hora), ''), '10:00'),
    v_nombre,
    btrim(coalesce(p_telefono, '')),
    upper(btrim(coalesce(p_cedula, ''))),
    coalesce(nullif(btrim(p_motivo), ''), 'Examen visual'),
    'Pendiente',
    btrim(coalesce(p_notas, '')),
    v_usuario,
    now(),
    now()
  )
  on conflict (id) do update set
    fecha = excluded.fecha,
    hora = excluded.hora,
    paciente_nombre = excluded.paciente_nombre,
    telefono = excluded.telefono,
    cedula = excluded.cedula,
    motivo = excluded.motivo,
    notas = excluded.notas,
    updated_at = now()
  returning * into v_fila;
  return to_jsonb(v_fila);
end;
$function$;
create or replace function public.actualizar_estado_cita(
  p_id uuid,
  p_estado text
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $function$
declare
  v_fila public.citas_agenda;
begin
  if auth.uid() is null then
    raise exception 'Autenticación requerida.' using errcode = '42501';
  end if;
  if p_id is null or btrim(coalesce(p_estado, '')) = '' then
    raise exception 'Identificador y estado de cita son obligatorios.' using errcode = '22023';
  end if;
  update public.citas_agenda
     set estado = btrim(p_estado),
         updated_at = now()
   where id = p_id
   returning * into v_fila;
  if not found then
    raise exception 'La cita solicitada no existe.' using errcode = 'P0002';
  end if;
  return to_jsonb(v_fila);
end;
$function$;
create or replace function public.eliminar_cita(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $function$
begin
  if auth.uid() is null then
    raise exception 'Autenticación requerida.' using errcode = '42501';
  end if;
  if p_id is null then
    raise exception 'El identificador de la cita es obligatorio.' using errcode = '22023';
  end if;
  delete from public.citas_agenda where id = p_id;
  return jsonb_build_object('ok', true, 'id', p_id);
end;
$function$;
revoke all on function public.agendar_cita(uuid, date, text, text, text, text, text, text) from public, anon;
grant execute on function public.agendar_cita(uuid, date, text, text, text, text, text, text) to authenticated;
revoke all on function public.actualizar_estado_cita(uuid, text) from public, anon;
grant execute on function public.actualizar_estado_cita(uuid, text) to authenticated;
revoke all on function public.eliminar_cita(uuid) from public, anon;
grant execute on function public.eliminar_cita(uuid) to authenticated;
-- 2) Jornadas y movimientos de Caja Diaria
create table if not exists public.caja_jornadas (
  id uuid primary key default extensions.gen_random_uuid(),
  fecha date not null default current_date,
  estado text not null default 'abierta' check (estado in ('abierta', 'cerrada')),
  monto_inicial numeric(12,2) not null default 0 check (monto_inicial >= 0),
  saldo_esperado numeric(12,2) not null default 0,
  saldo_contado numeric(12,2),
  diferencia numeric(12,2) not null default 0,
  desglose_metodos jsonb not null default '{}'::jsonb,
  abierta_por text,
  cerrada_por text,
  observaciones text,
  abierta_en timestamptz not null default now(),
  cerrada_en timestamptz,
  created_by uuid default auth.uid()
);
create index if not exists idx_caja_jornadas_fecha_estado on public.caja_jornadas (fecha desc, estado);
alter table public.caja_jornadas enable row level security;
drop policy if exists caja_jornadas_lectura_autenticados on public.caja_jornadas;
create policy caja_jornadas_lectura_autenticados on public.caja_jornadas for select to authenticated using (true);
revoke all on public.caja_jornadas from public, anon, authenticated;
grant select on public.caja_jornadas to authenticated;
create table if not exists public.caja_movimientos (
  id uuid primary key default extensions.gen_random_uuid(),
  jornada_id uuid not null references public.caja_jornadas(id) on delete cascade,
  tipo text not null check (tipo in ('ingreso', 'retiro', 'retiro_parcial')),
  metodo_pago text not null default 'efectivo',
  concepto text not null,
  monto numeric(12,2) not null check (monto > 0),
  referencia text,
  registrado_por text,
  creado_en timestamptz not null default now(),
  created_by uuid default auth.uid()
);
create index if not exists idx_caja_movimientos_jornada on public.caja_movimientos (jornada_id, creado_en desc);
alter table public.caja_movimientos enable row level security;
drop policy if exists caja_movimientos_lectura_autenticados on public.caja_movimientos;
create policy caja_movimientos_lectura_autenticados on public.caja_movimientos for select to authenticated using (true);
revoke all on public.caja_movimientos from public, anon, authenticated;
grant select on public.caja_movimientos to authenticated;
create or replace function public.abrir_jornada_caja(
  p_fecha date default current_date,
  p_monto_inicial numeric default 0,
  p_abierta_por text default null,
  p_observaciones text default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $function$
declare
  v_usuario uuid := auth.uid();
  v_fecha date := coalesce(p_fecha, current_date);
  v_abierta public.caja_jornadas;
  v_nueva public.caja_jornadas;
begin
  if v_usuario is null then
    raise exception 'Autenticación requerida.' using errcode = '42501';
  end if;
  select * into v_abierta
    from public.caja_jornadas
   where estado = 'abierta'
   order by abierta_en asc
   limit 1
   for update;
  if found then
    if v_abierta.fecha < v_fecha then
      return jsonb_build_object('ok', false, 'codigo', 'CAJA_PENDIENTE', 'jornada', to_jsonb(v_abierta));
    end if;
    return jsonb_build_object('ok', true, 'jornada', to_jsonb(v_abierta));
  end if;
  insert into public.caja_jornadas (
    fecha, estado, monto_inicial, saldo_esperado, abierta_por, observaciones, abierta_en, created_by
  ) values (
    v_fecha,
    'abierta',
    greatest(0, coalesce(p_monto_inicial, 0)),
    greatest(0, coalesce(p_monto_inicial, 0)),
    nullif(btrim(coalesce(p_abierta_por, '')), ''),
    nullif(btrim(coalesce(p_observaciones, '')), ''),
    now(),
    v_usuario
  )
  returning * into v_nueva;
  return jsonb_build_object('ok', true, 'jornada', to_jsonb(v_nueva));
end;
$function$;
create or replace function public.registrar_movimiento_caja(
  p_jornada_id uuid default null,
  p_tipo text default 'retiro',
  p_metodo_pago text default 'efectivo',
  p_concepto text default '',
  p_monto numeric default 0,
  p_referencia text default null,
  p_registrado_por text default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $function$
declare
  v_usuario uuid := auth.uid();
  v_jornada_id uuid := p_jornada_id;
  v_tipo_norm text := lower(btrim(coalesce(p_tipo, 'retiro')));
  v_concepto text := btrim(coalesce(p_concepto, ''));
  v_fila public.caja_movimientos;
begin
  if v_usuario is null then
    raise exception 'Autenticación requerida.' using errcode = '42501';
  end if;
  if coalesce(p_monto, 0) <= 0 then
    raise exception 'El monto del movimiento debe ser mayor a cero.' using errcode = '22023';
  end if;
  if v_concepto = '' then
    raise exception 'El concepto del movimiento es obligatorio.' using errcode = '22023';
  end if;
  if v_tipo_norm in ('salida', 'egreso') then
    v_tipo_norm := 'retiro';
  elsif v_tipo_norm = 'entrada' then
    v_tipo_norm := 'ingreso';
  end if;
  if v_tipo_norm not in ('ingreso', 'retiro', 'retiro_parcial') then
    v_tipo_norm := 'retiro';
  end if;
  if v_jornada_id is null then
    select id into v_jornada_id
      from public.caja_jornadas
     where estado = 'abierta'
     order by abierta_en desc
     limit 1;
  end if;
  if v_jornada_id is null then
    return jsonb_build_object('ok', false, 'codigo', 'SIN_JORNADA_ABIERTA');
  end if;
  insert into public.caja_movimientos (
    jornada_id, tipo, metodo_pago, concepto, monto, referencia, registrado_por, creado_en, created_by
  ) values (
    v_jornada_id,
    v_tipo_norm,
    coalesce(nullif(lower(btrim(p_metodo_pago)), ''), 'efectivo'),
    v_concepto,
    round(p_monto::numeric, 2),
    nullif(btrim(coalesce(p_referencia, '')), ''),
    nullif(btrim(coalesce(p_registrado_por, '')), ''),
    now(),
    v_usuario
  )
  returning * into v_fila;
  return jsonb_build_object('ok', true, 'movimiento', to_jsonb(v_fila));
end;
$function$;
create or replace function public.cerrar_jornada_caja(
  p_jornada_id uuid,
  p_saldo_contado numeric default 0,
  p_desglose_metodos jsonb default '{}'::jsonb,
  p_observaciones text default null,
  p_cerrada_por text default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $function$
declare
  v_esperado numeric(12,2);
  v_contado numeric(12,2) := round(coalesce(p_saldo_contado, 0)::numeric, 2);
  v_dif numeric(12,2);
  v_fila public.caja_jornadas;
begin
  if auth.uid() is null then
    raise exception 'Autenticación requerida.' using errcode = '42501';
  end if;
  if p_jornada_id is null then
    raise exception 'El identificador de la jornada es obligatorio.' using errcode = '22023';
  end if;
  v_esperado := coalesce(
    nullif(btrim(coalesce(p_desglose_metodos ->> 'esperadoGeneral', '')), '')::numeric,
    0
  );
  v_dif := coalesce(
    nullif(btrim(coalesce(p_desglose_metodos ->> 'diferencia', '')), '')::numeric,
    v_contado - v_esperado
  );
  update public.caja_jornadas
     set estado = 'cerrada',
         saldo_esperado = v_esperado,
         saldo_contado = v_contado,
         diferencia = v_dif,
         desglose_metodos = coalesce(p_desglose_metodos, '{}'::jsonb),
         observaciones = coalesce(nullif(btrim(coalesce(p_observaciones, '')), ''), observaciones),
         cerrada_por = nullif(btrim(coalesce(p_cerrada_por, '')), ''),
         cerrada_en = now()
   where id = p_jornada_id
   returning * into v_fila;
  if not found then
    raise exception 'La jornada de caja no existe.' using errcode = 'P0002';
  end if;
  return jsonb_build_object('ok', true, 'jornada', to_jsonb(v_fila));
end;
$function$;
revoke all on function public.abrir_jornada_caja(date, numeric, text, text) from public, anon;
grant execute on function public.abrir_jornada_caja(date, numeric, text, text) to authenticated;
revoke all on function public.registrar_movimiento_caja(uuid, text, text, text, numeric, text, text) from public, anon;
grant execute on function public.registrar_movimiento_caja(uuid, text, text, text, numeric, text, text) to authenticated;
revoke all on function public.cerrar_jornada_caja(uuid, numeric, jsonb, text, text) from public, anon;
grant execute on function public.cerrar_jornada_caja(uuid, numeric, jsonb, text, text) to authenticated;
-- 3) Datos de tutor y antecedentes estructurados en pacientes_perfil
alter table public.pacientes_perfil
  add column if not exists es_menor boolean not null default false,
  add column if not exists tutor_nombre text,
  add column if not exists tutor_parentesco text,
  add column if not exists tutor_telefono text,
  add column if not exists tutor_correo text,
  add column if not exists tutor_paciente_id uuid,
  add column if not exists datos_pediatricos jsonb not null default '{}'::jsonb,
  add column if not exists antecedentes_estructurados jsonb not null default '{}'::jsonb,
  add column if not exists estado_paciente text not null default 'activo';
create or replace function public.guardar_datos_tutor_paciente(
  p_paciente_id text,
  p_es_menor boolean default false,
  p_tutor_nombre text default null,
  p_tutor_parentesco text default null,
  p_tutor_telefono text default null,
  p_tutor_correo text default null,
  p_tutor_paciente_id uuid default null,
  p_datos_pediatricos jsonb default '{}'::jsonb,
  p_antecedentes_estructurados jsonb default '{}'::jsonb,
  p_estado_paciente text default 'activo'
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $function$
declare
  v_clave text := btrim(coalesce(p_paciente_id, ''));
  v_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Autenticación requerida.' using errcode = '42501';
  end if;
  if v_clave = '' then
    return jsonb_build_object('ok', false, 'motivo', 'Falta identificador del paciente');
  end if;
  update public.pacientes_perfil p
     set es_menor = coalesce(p_es_menor, false),
         tutor_nombre = nullif(btrim(coalesce(p_tutor_nombre, '')), ''),
         tutor_parentesco = nullif(btrim(coalesce(p_tutor_parentesco, '')), ''),
         tutor_telefono = nullif(btrim(coalesce(p_tutor_telefono, '')), ''),
         tutor_correo = nullif(lower(btrim(coalesce(p_tutor_correo, ''))), ''),
         tutor_paciente_id = p_tutor_paciente_id,
         datos_pediatricos = coalesce(p_datos_pediatricos, '{}'::jsonb),
         antecedentes_estructurados = coalesce(p_antecedentes_estructurados, '{}'::jsonb),
         estado_paciente = coalesce(nullif(btrim(coalesce(p_estado_paciente, '')), ''), 'activo')
   where p.id::text = v_clave
      or upper(btrim(p.cedula)) = upper(v_clave)
   returning p.id into v_id;
  return jsonb_build_object('ok', v_id is not null, 'paciente_id', v_id);
end;
$function$;
revoke all on function public.guardar_datos_tutor_paciente(text, boolean, text, text, text, text, uuid, jsonb, jsonb, text) from public, anon;
grant execute on function public.guardar_datos_tutor_paciente(text, boolean, text, text, text, text, uuid, jsonb, jsonb, text) to authenticated;
-- 4) Proveedores de laboratorio, detalle de montaje y pruebas visuales digitales
create table if not exists public.proveedores_laboratorio (
  id uuid primary key default extensions.gen_random_uuid(),
  nombre text not null,
  contacto text,
  telefono text,
  whatsapp text,
  correo text,
  tiempo_entrega_dias integer not null default 5,
  notas text,
  activo boolean not null default true,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);
alter table public.proveedores_laboratorio enable row level security;
drop policy if exists proveedores_laboratorio_lectura_autenticados on public.proveedores_laboratorio;
create policy proveedores_laboratorio_lectura_autenticados on public.proveedores_laboratorio for select to authenticated using (true);
revoke all on public.proveedores_laboratorio from public, anon, authenticated;
grant select on public.proveedores_laboratorio to authenticated;
create or replace function public.guardar_proveedor_laboratorio(
  p_id uuid default null,
  p_nombre text default '',
  p_contacto text default null,
  p_telefono text default null,
  p_whatsapp text default null,
  p_correo text default null,
  p_tiempo_entrega_dias integer default 5,
  p_notas text default null,
  p_activo boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $function$
declare
  v_id uuid := coalesce(p_id, extensions.gen_random_uuid());
  v_nombre text := btrim(coalesce(p_nombre, ''));
  v_fila public.proveedores_laboratorio;
begin
  if auth.uid() is null then
    raise exception 'Autenticación requerida.' using errcode = '42501';
  end if;
  if v_nombre = '' then
    raise exception 'El nombre del laboratorio es obligatorio.' using errcode = '22023';
  end if;
  insert into public.proveedores_laboratorio (
    id, nombre, contacto, telefono, whatsapp, correo, tiempo_entrega_dias, notas, activo, creado_en, actualizado_en
  ) values (
    v_id,
    v_nombre,
    nullif(btrim(coalesce(p_contacto, '')), ''),
    nullif(btrim(coalesce(p_telefono, '')), ''),
    nullif(btrim(coalesce(p_whatsapp, '')), ''),
    nullif(lower(btrim(coalesce(p_correo, ''))), ''),
    greatest(0, coalesce(p_tiempo_entrega_dias, 5)),
    nullif(btrim(coalesce(p_notas, '')), ''),
    coalesce(p_activo, true),
    now(),
    now()
  )
  on conflict (id) do update set
    nombre = excluded.nombre,
    contacto = excluded.contacto,
    telefono = excluded.telefono,
    whatsapp = excluded.whatsapp,
    correo = excluded.correo,
    tiempo_entrega_dias = excluded.tiempo_entrega_dias,
    notas = excluded.notas,
    activo = excluded.activo,
    actualizado_en = now()
  returning * into v_fila;
  return to_jsonb(v_fila);
end;
$function$;
revoke all on function public.guardar_proveedor_laboratorio(uuid, text, text, text, text, text, integer, text, boolean) from public, anon;
grant execute on function public.guardar_proveedor_laboratorio(uuid, text, text, text, text, text, integer, text, boolean) to authenticated;
create table if not exists public.ordenes_montaje_detalle (
  pedido_id text primary key,
  laboratorio_nombre text not null default 'Laboratorio Interno',
  vision_tipo text not null default 'Visión lejana',
  horizontal_mm text,
  vertical_mm text,
  puente_mm text,
  diagonal_mm text,
  altura_pupilar_mm text,
  distancia_vertice_mm text,
  angulo_pantoscopico text,
  angulo_panoramico text,
  tinte_color text,
  fecha_entrega_sugerida text,
  folio_verificado boolean not null default false,
  actualizado_en timestamptz not null default now(),
  actualizado_por uuid default auth.uid()
);
alter table public.ordenes_montaje_detalle enable row level security;
drop policy if exists ordenes_montaje_detalle_lectura_autenticados on public.ordenes_montaje_detalle;
create policy ordenes_montaje_detalle_lectura_autenticados on public.ordenes_montaje_detalle for select to authenticated using (true);
revoke all on public.ordenes_montaje_detalle from public, anon, authenticated;
grant select on public.ordenes_montaje_detalle to authenticated;
create or replace function public.guardar_detalle_montaje_orden(
  p_pedido_id text,
  p_laboratorio_nombre text default 'Laboratorio Interno',
  p_vision_tipo text default 'Visión lejana',
  p_horizontal_mm text default null,
  p_vertical_mm text default null,
  p_puente_mm text default null,
  p_diagonal_mm text default null,
  p_altura_pupilar_mm text default null,
  p_distancia_vertice_mm text default null,
  p_angulo_pantoscopico text default null,
  p_angulo_panoramico text default null,
  p_tinte_color text default null,
  p_fecha_entrega_sugerida text default null,
  p_folio_verificado boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $function$
declare
  v_pedido text := btrim(coalesce(p_pedido_id, ''));
  v_fila public.ordenes_montaje_detalle;
begin
  if auth.uid() is null then
    raise exception 'Autenticación requerida.' using errcode = '42501';
  end if;
  if v_pedido = '' then
    raise exception 'El identificador del pedido es obligatorio.' using errcode = '22023';
  end if;
  insert into public.ordenes_montaje_detalle (
    pedido_id, laboratorio_nombre, vision_tipo, horizontal_mm, vertical_mm, puente_mm, diagonal_mm,
    altura_pupilar_mm, distancia_vertice_mm, angulo_pantoscopico, angulo_panoramico, tinte_color,
    fecha_entrega_sugerida, folio_verificado, actualizado_en, actualizado_por
  ) values (
    v_pedido,
    coalesce(nullif(btrim(coalesce(p_laboratorio_nombre, '')), ''), 'Laboratorio Interno'),
    coalesce(nullif(btrim(coalesce(p_vision_tipo, '')), ''), 'Visión lejana'),
    nullif(btrim(coalesce(p_horizontal_mm, '')), ''),
    nullif(btrim(coalesce(p_vertical_mm, '')), ''),
    nullif(btrim(coalesce(p_puente_mm, '')), ''),
    nullif(btrim(coalesce(p_diagonal_mm, '')), ''),
    nullif(btrim(coalesce(p_altura_pupilar_mm, '')), ''),
    nullif(btrim(coalesce(p_distancia_vertice_mm, '')), ''),
    nullif(btrim(coalesce(p_angulo_pantoscopico, '')), ''),
    nullif(btrim(coalesce(p_angulo_panoramico, '')), ''),
    nullif(btrim(coalesce(p_tinte_color, '')), ''),
    nullif(btrim(coalesce(p_fecha_entrega_sugerida, '')), ''),
    coalesce(p_folio_verificado, false),
    now(),
    auth.uid()
  )
  on conflict (pedido_id) do update set
    laboratorio_nombre = excluded.laboratorio_nombre,
    vision_tipo = excluded.vision_tipo,
    horizontal_mm = excluded.horizontal_mm,
    vertical_mm = excluded.vertical_mm,
    puente_mm = excluded.puente_mm,
    diagonal_mm = excluded.diagonal_mm,
    altura_pupilar_mm = excluded.altura_pupilar_mm,
    distancia_vertice_mm = excluded.distancia_vertice_mm,
    angulo_pantoscopico = excluded.angulo_pantoscopico,
    angulo_panoramico = excluded.angulo_panoramico,
    tinte_color = excluded.tinte_color,
    fecha_entrega_sugerida = excluded.fecha_entrega_sugerida,
    folio_verificado = excluded.folio_verificado,
    actualizado_en = now(),
    actualizado_por = auth.uid()
  returning * into v_fila;
  return to_jsonb(v_fila);
end;
$function$;
revoke all on function public.guardar_detalle_montaje_orden(text, text, text, text, text, text, text, text, text, text, text, text, text, boolean) from public, anon;
grant execute on function public.guardar_detalle_montaje_orden(text, text, text, text, text, text, text, text, text, text, text, text, text, boolean) to authenticated;
create table if not exists public.pruebas_visuales_digitales (
  id uuid primary key default extensions.gen_random_uuid(),
  paciente_id text,
  paciente_nombre text not null default 'Paciente',
  tipo_prueba text not null default 'General',
  ojo text not null default 'AO',
  resultado_resumen text not null default '',
  detalle_json jsonb not null default '{}'::jsonb,
  creado_en timestamptz not null default now(),
  created_by uuid default auth.uid()
);
create index if not exists idx_pruebas_visuales_creado_en on public.pruebas_visuales_digitales (creado_en desc);
alter table public.pruebas_visuales_digitales enable row level security;
drop policy if exists pruebas_visuales_digitales_lectura_autenticados on public.pruebas_visuales_digitales;
create policy pruebas_visuales_digitales_lectura_autenticados on public.pruebas_visuales_digitales for select to authenticated using (true);
revoke all on public.pruebas_visuales_digitales from public, anon, authenticated;
grant select on public.pruebas_visuales_digitales to authenticated;
create or replace function public.guardar_prueba_visual_digital(
  p_paciente_id text default null,
  p_paciente_nombre text default 'Paciente',
  p_tipo_prueba text default 'General',
  p_ojo text default 'AO',
  p_resultado_resumen text default '',
  p_detalle_json jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $function$
declare
  v_fila public.pruebas_visuales_digitales;
begin
  if auth.uid() is null then
    raise exception 'Autenticación requerida.' using errcode = '42501';
  end if;
  insert into public.pruebas_visuales_digitales (
    paciente_id, paciente_nombre, tipo_prueba, ojo, resultado_resumen, detalle_json, creado_en, created_by
  ) values (
    nullif(btrim(coalesce(p_paciente_id, '')), ''),
    coalesce(nullif(btrim(coalesce(p_paciente_nombre, '')), ''), 'Paciente'),
    coalesce(nullif(btrim(coalesce(p_tipo_prueba, '')), ''), 'General'),
    coalesce(nullif(btrim(coalesce(p_ojo, '')), ''), 'AO'),
    btrim(coalesce(p_resultado_resumen, '')),
    coalesce(p_detalle_json, '{}'::jsonb),
    now(),
    auth.uid()
  )
  returning * into v_fila;
  return to_jsonb(v_fila);
end;
$function$;
revoke all on function public.guardar_prueba_visual_digital(text, text, text, text, text, jsonb) from public, anon;
grant execute on function public.guardar_prueba_visual_digital(text, text, text, text, text, jsonb) to authenticated;
-- 5) Limpieza automatica de tablas satelite al borrar definitivamente un paciente
create or replace function public.limpiar_satelites_paciente_eliminado()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $function$
begin
  if current_setting('app.eliminacion_paciente', true) = 'on' then
    delete from public.citas_agenda
     where btrim(coalesce(cedula, '')) <> ''
       and upper(btrim(cedula)) = upper(btrim(coalesce(old.cedula, '')));
    delete from public.pruebas_visuales_digitales
     where paciente_id = old.id::text
        or (btrim(coalesce(old.cedula, '')) <> '' and upper(btrim(coalesce(paciente_id, ''))) = upper(btrim(old.cedula)));
  end if;
  return old;
end;
$function$;
drop trigger if exists trg_limpiar_satelites_paciente on public.pacientes_perfil;
create trigger trg_limpiar_satelites_paciente
  before delete on public.pacientes_perfil
  for each row execute function public.limpiar_satelites_paciente_eliminado();
create or replace function public.limpiar_montaje_pedido_eliminado()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $function$
begin
  if current_setting('app.eliminacion_paciente', true) = 'on' then
    delete from public.ordenes_montaje_detalle where pedido_id = old.id::text;
  end if;
  return old;
end;
$function$;
drop trigger if exists trg_limpiar_montaje_pedido on public.pedidos_ventas;
create trigger trg_limpiar_montaje_pedido
  before delete on public.pedidos_ventas
  for each row execute function public.limpiar_montaje_pedido_eliminado();
commit;
