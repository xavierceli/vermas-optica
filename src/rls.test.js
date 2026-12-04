import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const SRC = join(dirname(fileURLToPath(import.meta.url)));
const MIGRACIONES = join(SRC, '..', 'supabase', 'migrations');
const leerRuta = ruta => readFileSync(ruta, 'utf8');
const MIGRACION = '202609240012_rls_solo_lectura.sql';
const TABLAS = ['consultas_clinicas', 'inventario', 'lista_precios', 'pacientes_perfil', 'pedidos_ventas'];
const VISTAS = ['vista_pacientes', 'vista_pacientes_unicos'];

/** El SQL sin comentarios: los comentarios describen lo que se elimina y si se
 *  comprobaran, un test que los leyera daria un falso positivo. */
const sql = () => leerRuta(join(MIGRACIONES, MIGRACION)).replace(/--[^\n]*/g, '');

// Las politicas de la base se crean a mano en el panel de Supabase, asi que no
// aparecen en el codigo: el unico lugar donde quedan escritas es esta
// migracion. Estos tests la vigilan, porque una politica de mas aqui no rompe
// la app de inmediato: la rompe el dia que alguien conceda un permiso.

// --- La migracion deja las tablas en solo lectura -------------------------
test('se van las politicas que permitirian escritura directa', () => {
  for (const tabla of TABLAS) {
    assert.ok(
      sql().includes(`drop policy if exists "Acceso total autenticados" on public.${tabla}`),
      'falta quitar "Acceso total autenticados" de ' + tabla
    );
  }
});

test('cada tabla de negocio queda con UNA politica, y es de solo lectura', () => {
  for (const tabla of TABLAS) {
    assert.match(
      sql(),
      new RegExp(`create policy ${tabla}_lectura_autenticados on public\\.${tabla}\\s+for select to authenticated`),
      'falta la politica de solo lectura de ' + tabla
    );
  }
  assert.ok(
    !/create policy[\s\S]{0,140}\bfor all\b/i.test(sql()),
    'no debe quedar ninguna politica "for all": la que se creo asi permitia '
    + 'INSERT/UPDATE/DELETE a cualquiera con sesion'
  );
  assert.ok(
    !/create policy[\s\S]{0,140}\bto\s+public\b/i.test(sql()),
    'ninguna politica debe abrirse al rol publico'
  );
});

test('las vistas quedan sin permisos de escritura', () => {
  for (const vista of VISTAS) {
    assert.ok(sql().includes(`revoke all on public.${vista} from public, anon, authenticated;`), vista);
    assert.ok(sql().includes(`grant select on public.${vista} to authenticated;`), vista);
    assert.doesNotMatch(
      sql(),
      new RegExp(`(?:create|drop)\\s+policy[^;]*\\bon\\s+public\\.${vista}\\b`, 'i'),
      `${vista} es una vista y no debe tener politicas RLS`
    );
  }
  // PostgreSQL no admite politicas RLS sobre vistas. El acceso se controla
  // mediante GRANT/REVOKE, no con CREATE/DROP POLICY.
  assert.ok(
    !/alter\s+table\s+public\.vista_pacientes(_unicos)?\s+enable\s+row\s+level\s+security/i.test(sql()),
    'PostgreSQL no admite activar RLS directamente sobre vistas'
  );
});

test('anon se queda sin permisos en las tablas de negocio', () => {
  for (const tabla of TABLAS) {
    assert.ok(sql().includes(`revoke all on public.${tabla} from public, anon;`), 'falta el revoke de PUBLIC/anon en ' + tabla);
  }
});

test('el historial de revisiones se queda sin ningun permiso, no solo sin SELECT', () => {
  // La RLS sin politicas ya lo bloquea todo, pero los permisos heredados de
  // escritura eran una mina para el dia que se exponga el historial en la app.
  assert.ok(
    sql().includes('revoke all on public.consultas_clinicas_revisiones from public, anon, authenticated;'),
    'debe revocarse TODO, no solo SELECT'
  );
});

// --- Limpieza puntual de un paciente de prueba ---------------------------
test('la migracion de limpieza archiva por id explicito y es idempotente', () => {
  const fuente = leerRuta(join(MIGRACIONES, '202609240013_archiva_consultas_prueba.sql'));
  // Por id y no por cedula: los ids son los del servidor y no dependen de como
  // este escrito el documento en cada ficha.
  assert.match(fuente, /where archived_at is null/i, 'debe tocar solo lo que falta archivar');
  assert.match(fuente, /set archived_at = now\(\)/i);
  for (const sufijo of ['1a0298a0', '25157037', '84deef12', 'd7cf3787']) {
    assert.ok(fuente.includes(sufijo), 'falta la consulta ' + sufijo);
  }
  assert.ok(
    !/delete\s+from/i.test(fuente),
    'esta migracion archiva, nunca borra: el historial clinico no se elimina'
  );
});

const listarCodigoRecursivo = dir => {
  const salida = [];
  for (const entrada of readdirSync(dir)) {
    const ruta = join(dir, entrada);
    if (statSync(ruta).isDirectory()) {
      salida.push(...listarCodigoRecursivo(ruta));
    } else if (/\.(js|jsx)$/.test(entrada) && !entrada.includes('.test.')) {
      salida.push(ruta);
    }
  }
  return salida;
};

// --- Y la app sigue sin escribir nunca directamente -----------------------
test('la app NO escribe en ninguna tabla: todo entra por funciones del servidor', () => {
  const escrituras = [];
  for (const ruta of listarCodigoRecursivo(SRC)) {
    const fuente = leerRuta(ruta);
    const patron = /\.from\('([a-z_]+)'\)\s*\.(insert|update|delete|upsert)\(/g;
    let m;
    while ((m = patron.exec(fuente)) !== null) {
      escrituras.push(`${ruta.replace(SRC + '/', '')}: ${m[1]}.${m[2]}()`);
    }
  }
  assert.deepEqual(
    escrituras,
    [],
    'una escritura directa saltaria la RLS y las validaciones del servidor: ' + escrituras.join(', ')
  );
});

test('031: tablas operativas nuevas tienen RLS de solo lectura y sus 10 RPCs security definer', () => {
  const crudo = leerRuta(join(MIGRACIONES, '202609240031_modulos_operativos_rpc.sql'));
  assert.ok(!/\r?\n\s*\r?\n/.test(crudo.trim()), '031 no debe tener lineas en blanco para el SQL Editor');
  const limpio = crudo.replace(/--[^\n]*/g, '');
  assert.match(limpio, /^\s*begin;/im);
  assert.match(limpio, /\bcommit;/i);

  const delimitadores = (limpio.match(/\$function\$/g) || []).length;
  assert.ok(delimitadores >= 24 && delimitadores % 2 === 0, `delimitadores $function$ desbalanceados: ${delimitadores}`);

  for (const politicaDirecta of ['citas_agenda_insert_auth', 'citas_agenda_update_auth', 'citas_agenda_delete_auth']) {
    assert.ok(limpio.includes(`drop policy if exists "${politicaDirecta}" on public.citas_agenda`), politicaDirecta);
  }

  const tablasSoloLectura = [
    'citas_agenda',
    'caja_jornadas',
    'caja_movimientos',
    'proveedores_laboratorio',
    'ordenes_montaje_detalle',
    'pruebas_visuales_digitales'
  ];
  for (const tabla of tablasSoloLectura) {
    assert.match(
      limpio,
      new RegExp(`create policy ${tabla}_lectura_autenticados on public\\.${tabla}\\s+for select to authenticated`),
      `falta politica de solo lectura en ${tabla}`
    );
    assert.ok(
      limpio.includes(`revoke all on public.${tabla} from public, anon, authenticated;`),
      `falta revoke total en ${tabla}`
    );
  }

  const rpcsEsperadas = [
    'agendar_cita',
    'actualizar_estado_cita',
    'eliminar_cita',
    'abrir_jornada_caja',
    'registrar_movimiento_caja',
    'cerrar_jornada_caja',
    'guardar_datos_tutor_paciente',
    'guardar_proveedor_laboratorio',
    'guardar_detalle_montaje_orden',
    'guardar_prueba_visual_digital'
  ];
  for (const rpc of rpcsEsperadas) {
    assert.match(limpio, new RegExp(`create or replace function public\\.${rpc}\\b`), `falta RPC ${rpc}`);
  }
});
