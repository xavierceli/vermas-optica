import { supabase } from './supabaseClient';
import { localDb, nowIso, requestPersistentStorage, getMeta, setMeta } from './localDb';
import { cacheServerCatalog, cacheServerHistorial, enColaEscritura, markLocalOperationSynced, ejecutarMantenimiento, revisarEspacio } from './localRepository';
import { mostrarAviso } from './avisos';
import { paginarConsulta } from './paginacion';
import { esFalloDeRed } from './reglas';
import { clasificarFallo, mensajeDeFallo } from './clasificarFallo';
import { registrarConflicto } from './registroConflictos';
import { aplicarEliminacionesRemotas, reconciliarConServidor } from './eliminacionPaciente';
import { consultarHistorial } from './repositorio/vistaHistorial';

// Topes de paginación declarados al inicio para evitar valores indefinidos
const TAMPAGINA_HISTORIAL = 200;
// 100 páginas x 200 = 20.000 consultas de historial soportadas
const MAX_PAGINAS_HISTORIAL = 100;
// Tolerancia ampliada a 30s para conexiones móviles con latencia alta
const TIEMPO_LIMITE_MS = 30000;
const DIAS_RETENCION_DESCARTADAS = 7;
const MAX_INTENTOS = 5;
const TIEMPO_ESPERA_BASE_MS = 15000;

let running = false;
// Promesa de la sincronizacion en curso. Permite que las llamadas que llegan
// mientras hay una en marcha esperen a que termine en vez de devolver un
// snapshot a medias.
let runningPromise = null;
let started = false;
let intervalId = null;
let unsubscribeFocus = null;
const listeners = new Set();

const initialStatus = {
  phase: 'idle',
  online: typeof navigator === 'undefined' ? true : navigator.onLine,
  pending: 0,
  conflicts: 0,
  descartadas: 0,
  lastSync: null,
  lastError: null,
  historialParcial: false,
  historialDescargadas: 0,
  historialTope: TAMPAGINA_HISTORIAL * MAX_PAGINAS_HISTORIAL,
  // Uso del almacenamiento del navegador (null si no se puede medir).
  almacenamiento: null
};

let status = { ...initialStatus };
let sesionAusente = false;

const esFalloDeSesion = error => {
  if (!error) return false;
  const codigo = String(error.code || '');
  return error.status === 401
    || error.status === 403
    || codigo === '42501'
    || codigo.startsWith('PGRST301');
};

const conTimeout = (promesa, ms, etiqueta) => {
  let timerId;
  const timeoutPromise = new Promise((_, reject) => {
    timerId = setTimeout(() => reject(new Error(`Tiempo agotado (${ms / 1000}s) en ${etiqueta}`)), ms);
  });

  return Promise.race([promesa, timeoutPromise]).finally(() => {
    if (timerId) clearTimeout(timerId);
  });
};

export const fijarSesionAusente = activa => {
  sesionAusente = Boolean(activa);
  if (sesionAusente) {
    status.online = false;
    status.phase = 'offline';
  } else {
    status.online = typeof navigator === 'undefined' ? true : navigator.onLine;
    status.phase = status.pending > 0 ? 'pending' : 'synced';
  }
  emit();
};

/**
 * ¿Estamos sin sesión con la nube? Es el caso del modo PIN local: hay internet,
 * pero lo pendiente NO sube hasta que el usuario entre con su contraseña. Los
 * avisos usan esto para no prometer una subida que no va a ocurrir.
 */
export const sinSesionActiva = () => sesionAusente;

const emit = () => {
  status = { ...status };
  listeners.forEach(listener => listener(status));
};

const purgarDescartadas = async () => {
  const limite = Date.now() - DIAS_RETENCION_DESCARTADAS * 24 * 60 * 60 * 1000;
  const viejas = await localDb.outbox.where('status').equals('descartada').toArray();
  const aBorrar = viejas.filter(op => new Date(op.updatedAt || op.createdAt).getTime() < limite);
  if (aBorrar.length === 0) return 0;
  await localDb.outbox.bulkDelete(aBorrar.map(op => op.id));
  return aBorrar.length;
};

const refrescarItemsDeVenta = async operation => {
  if (operation.type !== 'CREAR_VENTA' && operation.type !== 'EDITAR_VENTA') return operation;
  const items = await localDb.saleItems.where('saleId').equals(operation.entityId).toArray();
  const resueltos = items
    .filter(item => item?.inventoryId !== null && item?.inventoryId !== undefined)
    .map(item => ({ inventario_id: item.inventoryId, codigo: null, cantidad: Math.max(1, Number(item.quantity) || 1) }));
  
  const actuales = operation?.payload?.p_payload?.items || [];
  if (JSON.stringify(actuales) === JSON.stringify(resueltos)) return operation;

  const actualizado = {
    ...operation,
    attempts: 0,
    status: 'pending',
    lastError: null,
    payload: { ...operation.payload, p_payload: { ...operation.payload.p_payload, items: resueltos } }
  };
  await localDb.outbox.put(actualizado);
  return actualizado;
};

const marcarPendientePorRed = async operation => {
  await localDb.outbox.put({
    ...operation,
    status: 'pending',
    lastError: null,
    updatedAt: nowIso()
  });
  status.online = false;
  status.phase = 'offline';
};

const refreshCounts = async () => {
  // Solo se leen las filas de cada estado por su indice: esto corre varias
  // veces por ciclo de sync y antes leia TODO el outbox en memoria.
  const conflictos = await localDb.outbox.where('status').equals('conflict').count();
  const descartadas = await localDb.outbox.where('status').equals('descartada').count();
  const conFallos = await localDb.outbox.where('status').anyOf(['failed', 'conflict']).toArray();
  status.pending = await localDb.outbox.where('status').anyOf(['pending', 'failed']).count();
  status.conflicts = conflictos;
  status.fallos = conFallos
    .map(row => ({ tipo: row.type, motivo: row.lastError || 'Sin detalle del servidor', estado: row.status }));
  status.descartadas = descartadas;
};

const subscribe = listener => {
  listeners.add(listener);
  listener(status);
  return () => listeners.delete(listener);
};

export const obtenerDetalleCola = async () => {
  const operaciones = await localDb.outbox.orderBy('createdAt').toArray();
  // El payload viaja al panel para poder mostrar QUE cambio quedo en conflicto
  // y compararlo con la ficha actual del servidor. Es la copia local del
  // equipo, no sale de aqui.
  return operaciones.map(op => ({
    id: op.id,
    tipo: op.type,
    entidad: op.entityId,
    estado: op.status,
    intentos: op.attempts || 0,
    motivo: op.lastError || null,
    creada: op.createdAt,
    payload: op.payload || null
  }));
};

export const reintentarOperacion = async (operationId) => {
  const operacion = await localDb.outbox.get(operationId);
  const cambios = { status: 'pending', lastError: null, attempts: 0, updatedAt: nowIso() };

  // Un conflicto de version se queda atascado para siempre si se reenvia con la
  // misma base: el servidor lo rechazaria una y otra vez. El reintento manual es
  // una decision del usuario ("guardar mi version"), asi que se quita la base.
  // La version que se pisa queda guardada en consultas_clinicas_revisiones, de
  // modo que sigue siendo recuperable.
  if (operacion?.type === 'GUARDAR_CONSULTA') {
    cambios.baseVersion = null;
    cambios.payload = {
      ...operacion.payload,
      p_payload: { ...operacion.payload?.p_payload, base_version: null }
    };
  }
  if (operacion?.type === 'EDITAR_VENTA') cambios.baseVersion = null;

  await localDb.outbox.update(operationId, cambios);
  await refreshCounts();
  emit();
  return sincronizarAhora({ pull: false });
};

export const descartarOperacion = async (operationId) => {
  await localDb.outbox.delete(operationId);
  await refreshCounts();
  emit();
  return obtenerDetalleCola();
};

export const descartarTodoLoAtascado = async () => {
  const atascadas = await localDb.outbox
    .filter(row => row.status === 'failed' || row.status === 'conflict' || row.status === 'descartada')
    .primaryKeys();
  if (atascadas.length > 0) await localDb.outbox.bulkDelete(atascadas);
  await refreshCounts();
  emit();
  return atascadas.length;
};

const markOperation = async (operation, nextStatus, error = null) => {
  await localDb.outbox.update(operation.id, {
    status: nextStatus,
    lastError: error,
    attempts: (operation.attempts || 0) + 1,
    updatedAt: nowIso()
  });
};

// Recibe TODOS los ids de inventario que aparecieron en ventas confirmadas del
// lote y los reconcilia con UNA sola consulta al servidor: antes eran una
// query por venta (patron N+1 dentro de applyResults).
const reconciliarStockVenta = async idsVentas => {
  if (!idsVentas || idsVentas.size === 0) return;
  const { data, error } = await supabase
    .from('inventario')
    .select('id,stock')
    .in('id', [...idsVentas]);
  if (error) return;

  await enColaEscritura(async () => {
    for (const row of data || []) {
      const local = await localDb.inventory.get(row.id);
      if (local) await localDb.inventory.put({ ...local, stock: Number(row.stock), syncStatus: 'synced', updatedAt: nowIso() });
    }
  }, 'bajo');
};

const finalizarOperacion = async (operation, estadoFinal, motivo) => {
  await markOperation(operation, estadoFinal, motivo);
};

const aplicarBackoff = async operation => {
  const intentos = operation.attempts || 0;
  if (intentos <= 0) return true;
  const espera = Math.min(TIEMPO_ESPERA_BASE_MS * (2 ** (intentos - 1)), 5 * 60 * 1000);
  const transcurrido = Date.now() - new Date(operation.updatedAt || operation.createdAt).getTime();
  return transcurrido >= espera;
};

// --- Mantenimiento del almacenamiento local ---------------------------------
// Corre como maximo una vez al dia. Libera blobs ya subidos y copias de cache
// redundantes, y avisa si el equipo se esta quedando sin espacio. Un fallo aqui
// no puede romper la sincronizacion: todo va envuelto y solo deja un aviso.
const UMBRAL_AVISO_CUOTA = 80;
const AVISO_CUOTA_CADA_MS = 24 * 60 * 60 * 1000;

const mantenimientoDiario = async () => {
  try {
    // La cola de escritura puede pausarse si hay tareas colgadas. El
    // mantenimiento no puede bloquear el ciclo de sincronizacion: si tarda
    // demasiado, se reintenta en la proxima pasada.
    const resultado = await conTimeout(ejecutarMantenimiento(), 15000, 'mantenimiento');
    if (!resultado.omitido && (resultado.adjuntos || resultado.cache)) {
      console.info(
        `[mantenimiento] liberados ${resultado.adjuntos} adjunto(s) y ${resultado.cache} copia(s) de cache.`
      );
    }
  } catch (error) {
    console.warn('[mantenimiento] fallo la limpieza:', error?.message || error);
  }

  try {
    const espacio = await conTimeout(revisarEspacio(), 5000, 'revisar almacenamiento');
    if (!espacio) {
      status.almacenamiento = null;
      return;
    }

    status.almacenamiento = {
      usado: espacio.usado,
      cuota: espacio.cuota,
      porcentaje: espacio.porcentaje,
      nivel: espacio.nivel
    };

    if (espacio.porcentaje < UMBRAL_AVISO_CUOTA) return;

    // Un aviso al dia como maximo: si se repitiera en cada sincronizacion
    // (cada 30 s) el usuario lo ignoraria.
    const ultimo = Number(await getMeta('avisoCuotaUltimo', 0)) || 0;
    if (Date.now() - ultimo < AVISO_CUOTA_CADA_MS) return;
    await setMeta('avisoCuotaUltimo', Date.now());

    mostrarAviso(
      `El almacenamiento de este equipo está al ${espacio.porcentaje} %. `
      + 'Libera espacio desde el panel de sincronización (Respaldo y espacio) para que la app siga guardando sin conexión.',
      'warning',
      9000
    );
  } catch (error) {
    console.warn('[mantenimiento] no se pudo revisar el espacio:', error?.message || error);
  }
};

const guardarVersionDeConsulta = async (operation, serverResult) => {
  if (operation.type !== 'GUARDAR_CONSULTA') return;
  const bruto = serverResult?.sync_version;
  if (bruto === null || bruto === undefined || bruto === '') return;
  const version = Number(bruto);
  if (!Number.isFinite(version)) return;

  const fila = await localDb.consultations.get(operation.entityId);
  if (!fila) return;
  await localDb.consultations.put({
    ...fila,
    syncVersion: version,
    updatedAt: nowIso()
  });
};

const applyResults = async results => {
  const fallos = [];
  const inventarioPorVerificar = new Set();
  for (const result of results || []) {
    const operation = await localDb.outbox.get(result.id);
    if (!operation) continue;

    if (result.status === 'applied' || result.status === 'synced') {
      const serverResult = result.result || {};
      if (operation.type === 'CREAR_VENTA' || operation.type === 'EDITAR_VENTA') {
        for (const item of serverResult.items || []) {
          const id = Number(item.inventario_id ?? item.inventory_id);
          if (Number.isFinite(id)) inventarioPorVerificar.add(id);
        }
      }
      if (operation.type === 'UPSERT_INVENTARIO' && serverResult.inventario) {
        const serverId = Number(serverResult.servidor_id);
        if (Number(operation.entityId) !== serverId) {
          await enColaEscritura(async () => {
            await localDb.saleItems.where('inventoryId').equals(operation.entityId).modify({ inventoryId: serverId });
            await localDb.inventoryMovements.where('inventoryId').equals(operation.entityId).modify({ inventoryId: serverId });
            await localDb.inventory.delete(operation.entityId);
            await localDb.inventory.put({ ...serverResult.inventario, syncStatus: 'synced', updatedAt: nowIso() });
          }, 'bajo');
        } else {
          await enColaEscritura(
            () => localDb.inventory.put({ ...serverResult.inventario, syncStatus: 'synced', updatedAt: nowIso() }),
            'bajo'
          );
        }
      } else if (operation.type === 'UPSERT_PRECIO' && serverResult.precio) {
        const serverId = Number(serverResult.servidor_id);
        await enColaEscritura(async () => {
          if (Number(operation.entityId) !== serverId) await localDb.prices.delete(operation.entityId);
          await localDb.prices.put({ ...serverResult.precio, syncStatus: 'synced', updatedAt: nowIso() });
        }, 'bajo');
      } else {
        // Guardar la version que devolvio el servidor permite que la proxima
        // edicion detecte si otro equipo se adelanto.
        await guardarVersionDeConsulta(operation, serverResult);
        await markLocalOperationSynced(operation);
        if (
          (operation.type === 'CREAR_VENTA' || operation.type === 'EDITAR_VENTA')
          && serverResult.version !== null
          && serverResult.version !== undefined
          && Number.isFinite(Number(serverResult.version))
        ) {
          const sale = await localDb.sales.get(operation.entityId);
          if (sale) await localDb.sales.put({ ...sale, version: Number(serverResult.version), syncStatus: 'synced' });
        }
      }
      await localDb.outbox.delete(operation.id);
    } else if (result.status === 'conflict') {
      const motivo = result.error || 'Conflicto de datos';
      await finalizarOperacion(operation, 'conflict', motivo);
      await registrarConflicto({ operation, motivo });
      fallos.push({ tipo: operation.type, motivo, estado: 'conflict' });
    } else {
      const motivo = result.error || 'La operación fue rechazada por el servidor';

      const clasificacion = clasificarFallo(motivo, {
        intentos: (operation.attempts || 0) + 1,
        maxIntentos: MAX_INTENTOS,
        tipo: operation.type
      });

      if (clasificacion === 'red') {
        await marcarPendientePorRed(operation);
        continue;
      }

      if (clasificacion === 'conflict') {
        const texto = mensajeDeFallo(motivo, 'conflict');
        await finalizarOperacion(operation, 'conflict', texto);
        await registrarConflicto({ operation, motivo: texto });
        fallos.push({ tipo: operation.type, motivo: texto, estado: 'conflict' });
      } else if (clasificacion === 'descartada') {
        const texto = mensajeDeFallo(motivo, 'descartada');
        await finalizarOperacion(operation, 'descartada', texto);
        fallos.push({
          tipo: operation.type,
          motivo: `${texto}. Descartada: revisar los datos antes de reintentarlo.`,
          estado: 'descartada'
        });
      } else {
        await markOperation(operation, 'failed', motivo);
        fallos.push({ tipo: operation.type, motivo, estado: 'failed', intentos: (operation.attempts || 0) + 1 });
      }
    }
  }
  if (inventarioPorVerificar.size > 0) await reconciliarStockVenta(inventarioPorVerificar);
  status.fallos = fallos;
  return fallos;
};

const subirAdjuntosPendientes = async () => {
  const operaciones = (await localDb.outbox.orderBy('createdAt').toArray())
    .filter(row => row.type === 'SUBIR_ADJUNTO' && (row.status === 'pending' || row.status === 'failed'));
  if (operaciones.length === 0) return;

  for (const operacion of operaciones) {
    const adjunto = await localDb.attachments.get(operacion.entityId);
    if (!adjunto) {
      await localDb.outbox.delete(operacion.id);
      continue;
    }
    try {
      // upsert: false evita requerir permisos UPDATE en storage.objects (restringidos
      // solo a admin en migracion 0028), permitiendo que personal suba comprobantes offline.
      const { error } = await conTimeout(
        supabase.storage
          .from(adjunto.bucket)
          .upload(adjunto.ruta, adjunto.blob, { contentType: adjunto.mime, upsert: false }),
        TIEMPO_LIMITE_MS,
        'subir adjunto'
      );
      if (error) {
        const msg = String(error.message || '');
        const yaExiste = String(error.statusCode || '') === '409' || /already exists|duplicate/i.test(msg);
        if (!yaExiste) throw new Error(msg || 'Error al subir archivo');
      }
      await localDb.attachments.put({ ...adjunto, status: 'uploaded', lastError: null, updatedAt: nowIso() });
      await localDb.outbox.delete(operacion.id);
    } catch (error) {
      const mensaje = error?.message || 'No se pudo subir el archivo';
      await markOperation(operacion, 'failed', mensaje);
      await localDb.attachments.put({ ...adjunto, status: 'failed', lastError: mensaje, updatedAt: nowIso() });
    }
  }
};

const descargarHistorialPaginado = async () => {
  const leerPagina = async (desde, limite) => {
    // consultarHistorial elige la vista (versionada o clasica) y reintenta solo
    // si la versionada todavia no existe en el servidor.
    const { data, error } = await consultarHistorial(nombre => supabase
      .from(nombre)
      .select('*')
      .order('fecha', { ascending: false })
      .order('id', { ascending: false })
      .range(desde, desde + limite - 1)
    );

    if (error) throw error;
    return data || [];
  };

  const { filas, paginasDescargadas } = await paginarConsulta({
    pageSize: TAMPAGINA_HISTORIAL,
    maxPaginas: MAX_PAGINAS_HISTORIAL,
    fetchPagina: leerPagina
  });
  return { filas, paginasDescargadas };
};

const leerCedulasArchivadasDelServidor = async () => {
  try {
    // Migracion 023: la vista pacientes_archivados deja la deduccion en el
    // servidor. Antes habia que bajar DOS veces la tabla completa de consultas
    // (vivas y archivadas) en cada sincronizacion para calcular lo mismo.
    const { data: desdeVista, error: errorVista } = await supabase
      .from('pacientes_archivados')
      .select('cedula');
    if (!errorVista) {
      const lista = [...new Set((desdeVista || [])
        .map(row => String(row?.cedula ?? '').trim().toUpperCase())
        .filter(Boolean))];
      await localDb.meta.put({ key: 'cedulasArchivadasServidor', value: lista, updatedAt: nowIso() });
      return;
    }

    // Sin la vista (migracion 023 todavia sin aplicar): el camino antiguo.
    const soloVivas = await supabase
      .from('consultas_clinicas')
      .select('paciente_id')
      .is('archived_at', null);
    if (soloVivas.error) throw soloVivas.error;

    const { data: archivadas, error: errorArchivadas } = await supabase
      .from('consultas_clinicas')
      .select('paciente_id')
      .not('archived_at', 'is', null);
    if (errorArchivadas) throw errorArchivadas;

    const conConsultaViva = new Set((soloVivas.data || []).map(r => String(r.paciente_id ?? '')));
    const idsArchivados = [...new Set((archivadas || [])
      .map(r => String(r.paciente_id ?? ''))
      .filter(id => id && !conConsultaViva.has(id)))];

    if (idsArchivados.length === 0) {
      await localDb.meta.put({ key: 'cedulasArchivadasServidor', value: [], updatedAt: nowIso() });
      return;
    }

    const { data: pacientes, error: errorPacientes } = await supabase
      .from('pacientes_perfil')
      .select('cedula')
      .in('id', idsArchivados);
    if (errorPacientes) throw errorPacientes;

    const lista = [...new Set((pacientes || [])
      .map(row => String(row?.cedula ?? '').trim().toUpperCase())
      .filter(Boolean))];
    await localDb.meta.put({ key: 'cedulasArchivadasServidor', value: lista, updatedAt: nowIso() });
  } catch (e) {
    console.warn('[sync] No se pudieron sincronizar las cédulas archivadas del servidor:', e?.message || e);
  }
};

const pullServerCache = async () => {
  const { data: sessionData } = await supabase.auth.getSession();
  if (!sessionData.session) return null;

  const results = await conTimeout(Promise.allSettled([
    supabase.from('inventario').select('*').order('id', { ascending: false }),
    supabase.from('lista_precios').select('*').order('id', { ascending: false })
  ]), TIEMPO_LIMITE_MS, 'pull de catalogo');
  const [inventoryResult, pricesResult] = results.map(result =>
    result.status === 'fulfilled' ? result.value : { data: null, error: result.reason }
  );

  if (inventoryResult.error) throw inventoryResult.error;
  if (pricesResult.error) console.warn('Tarifario local no actualizado:', pricesResult.error.message);

  let historialRows = [];
  let historialCompleto = false;
  try {
    const descargado = await descargarHistorialPaginado();
    historialRows = descargado.filas;
    status.historialDescargadas = descargado.filas.length;
    status.historialParcial = descargado.paginasDescargadas >= MAX_PAGINAS_HISTORIAL;
    historialCompleto = !status.historialParcial;
  } catch (error) {
    console.warn('Historial local no actualizado:', error?.message || error);
  }

  await leerCedulasArchivadasDelServidor();
  await cacheServerHistorial(historialRows);
  if (historialCompleto) {
    try {
      await reconciliarConServidor(historialRows, { permitirVacio: (inventoryResult.data || []).length > 0 });
    } catch (error) {
      console.warn('No se pudo reconciliar con el servidor:', error?.message || error);
    }
  }
  await cacheServerCatalog({ inventory: inventoryResult.data || [], prices: pricesResult.data || [] });
};

export const sincronizarAhora = async ({ pull = true } = {}) => {
  if (running) {
    // Ya hay una sincronizacion en curso: esperamos a que acabe antes de
    // devolver. Si no, quien llama (p. ej. obtenerDatos) refrescaria la
    // pantalla con el snapshot anterior -- vacio tras el primer inicio de
    // sesion -- y los datos descargados no aparecerian hasta recargar.
    if (runningPromise) {
      try { await runningPromise; } catch { /* el error ya quedo en `status` */ }
    } else {
      await refreshCounts();
      emit();
    }
    return status;
  }
  let finalizarEjecucion;
  runningPromise = new Promise(resolve => { finalizarEjecucion = resolve; });
  running = true;
  status.phase = 'syncing';
  status.lastError = null;
  status.fallos = [];
  status.sesionInvalida = false;
  emit();

  try {
    await requestPersistentStorage();
    await purgarDescartadas();
    await refreshCounts();
    if (status.online === false) {
      status.phase = 'offline';
      emit();
      return status;
    }

    await aplicarEliminacionesRemotas();
    await refreshCounts();
    await subirAdjuntosPendientes();
    await refreshCounts();

    const candidatas = (await localDb.outbox.orderBy('createdAt').toArray())
      .filter(row => (row.status === 'pending' || row.status === 'failed') && row.type !== 'SUBIR_ADJUNTO');
    const operations = [];
    for (const row of candidatas) {
      if (await aplicarBackoff(row)) operations.push(await refrescarItemsDeVenta(row));
    }

    // Envia un lote y, si la RPC falla ENTERA (excepcion, no rechazos por
    // operacion), lo parte en mitades hasta aislar la operacion que rompe la
    // llamada. Sin esto, una operacion venenosa a la cabeza de la cola abortaba
    // el ciclo sin marcarse como fallida: como no contaba intentos, el backoff
    // nunca empezaba y bloqueaba para siempre a todas las posteriores.
    const enviarLote = async batch => {
      try {
        const { data, error } = await conTimeout(
          supabase.rpc('aplicar_operaciones', { p_operaciones: batch }),
          TIEMPO_LIMITE_MS,
          'aplicar_operaciones'
        );
        if (error) throw error;
        await applyResults(data?.results || []);
      } catch (error) {
        // Cortes de red, timeouts y sesion caducada afectan a todo el lote:
        // que el ciclo entero se reintente en la proxima pasada.
        if (esFalloDeRed(error) || esFalloDeSesion(error)) throw error;
        if (batch.length === 1) {
          // Operacion aislada que rompe la RPC: se clasifica como cualquier
          // rechazo del servidor, para que cuente intentos, aplique backoff y
          // la cola siga avanzando con el resto.
          await applyResults([{ id: batch[0].id, status: 'rejected', error: error?.message || String(error) }]);
          return;
        }
        const mitad = Math.ceil(batch.length / 2);
        await enviarLote(batch.slice(0, mitad));
        await enviarLote(batch.slice(mitad));
      }
    };

    for (let index = 0; index < operations.length; index += 20) {
      const batch = operations.slice(index, index + 20);
      if (batch.length === 0) continue;
      await enviarLote(batch);
      await refreshCounts();
    }

    if (pull) await pullServerCache();
    await mantenimientoDiario();
    status.lastSync = nowIso();
    if (!sesionAusente) status.online = true;
    status.phase = status.pending > 0 ? 'pending' : 'synced';
    emit();
  } catch (error) {
    if (esFalloDeRed(error) && !sesionAusente) {
      status.online = false;
      status.phase = 'offline';
    } else {
      status.phase = status.online === false ? 'offline' : 'error';
    }
    status.lastError = error?.message || String(error);
    if (esFalloDeSesion(error)) {
      status.sesionInvalida = true;
      status.lastError = 'Tu sesión expiró. Inicia sesión nuevamente para sincronizar.';
    }
    await refreshCounts();
    emit();
  } finally {
    running = false;
    runningPromise = null;
    if (finalizarEjecucion) finalizarEjecucion();
  }
  return status;
};

export const iniciarMotorSync = () => {
  if (started || typeof window === 'undefined') return;
  started = true;
  const onOnline = () => {
    if (!sesionAusente) status.online = true;
    emit();
    void sincronizarAhora();
  };
  const onOffline = () => {
    status.online = false;
    status.phase = 'offline';
    emit();
  };
  const onFocus = () => { void sincronizarAhora({ pull: false }); };
  window.addEventListener('online', onOnline);
  window.addEventListener('offline', onOffline);
  window.addEventListener('focus', onFocus);
  unsubscribeFocus = () => {
    window.removeEventListener('online', onOnline);
    window.removeEventListener('offline', onOffline);
    window.removeEventListener('focus', onFocus);
    if (intervalId) clearInterval(intervalId);
    intervalId = null;
    started = false;
  };
  intervalId = window.setInterval(() => { void sincronizarAhora({ pull: false }); }, 30000);
  void sincronizarAhora();
};

export const detenerMotorSync = () => {
  if (unsubscribeFocus) unsubscribeFocus();
};

export const suscribirSync = subscribe;