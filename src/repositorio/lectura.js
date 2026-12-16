// ---------------------------------------------------------------------------
// LECTURA: SNAPSHOT LOCAL, CACHE DEL SERVIDOR Y MIGRACION
// ---------------------------------------------------------------------------
// Todo lo que solo LEE. Reune el estado del dispositivo en un unico objeto
// (obtenerSnapshotLocal), baja lo que hay en el servidor y lo guarda en local,
// y migra el cache antiguo de la version previa de la app.
// Codigo movido tal cual desde localRepository.js.
// ---------------------------------------------------------------------------
import { localDb, createUuid, getMeta, setMeta, nowIso } from '../localDb.js';
import { safeString, safeNum, archivada, normalizeCedula, buildInventoryIndex, deriveItems, locateInventory } from './base.js';

/**
 * Version de la consulta que vino del servidor.
 *
 * `vista_pacientes_versionada` la entrega como sync_version_consulta. Si el
 * servidor es antiguo (sin la migracion 024) o la vista no expone la version,
 * devuelve null y el equipo se comporta como antes: sin bloqueo optimista,
 * pero sin perder filas.
 */
export const versionDesdeFila = row => {
  const bruto = row?.sync_version_consulta ?? row?.sync_version ?? null;
  if (bruto === null || bruto === undefined || bruto === '') return null;
  const numero = Number(bruto);
  return Number.isFinite(numero) ? numero : null;
};

/**
 * Version de la venta que vino del servidor.
 *
 * Nunca fabrica 0 cuando la vista no expone `sync_version_venta`: si la venta
 * ya se edito en el servidor (`sync_version >= 1`) y otro equipo la descarga
 * con un 0 inventado, la siguiente edicion fallaria siempre con un falso
 * conflicto 40001. Con `null`, `editar_venta` acepta la edicion sin falso
 * bloqueo cuando la version previa no se conoce.
 */
export const versionVentaDesdeFila = row => {
  const bruto = row?.sync_version_venta ?? null;
  if (bruto === null || bruto === undefined || bruto === '') return null;
  const numero = Number(bruto);
  return Number.isFinite(numero) ? numero : null;
};

// FASE 2 de combos: si el servidor ya devuelve combo_id, gana el servidor.
// Si todavia no viene (migracion pendiente o venta previa), conservamos el
// snapshot local mientras el precio total coincida con el servidor.
const camposComboConservados = (localSale, row) => {
  if (safeString(row?.combo_id).trim() !== '') {
    return {
      combo_id: safeString(row.combo_id),
      combo_nombre: safeString(row.combo_nombre),
      combo_precio: row.combo_precio ?? ''
    };
  }
  const conservar = Boolean(localSale)
    && safeString(localSale.combo_id).trim() !== ''
    && safeNum(localSale.venta) === safeNum(row?.venta);
  return conservar ? {
    combo_id: localSale.combo_id,
    combo_nombre: localSale.combo_nombre,
    combo_precio: localSale.combo_precio
  } : {};
};

export const cacheServerHistorialImpl = async rows => {
  const [localPatients, localConsultations, localSales, cedulasLocales, cedulasServidor] = await Promise.all([
    localDb.patients.toArray(),
    localDb.consultations.toArray(),
    localDb.sales.toArray(),
    getMeta('cedulasArchivadas', []),
    getMeta('cedulasArchivadasServidor', [])
  ]);

  const cedulasBloqueadas = new Set([
    ...(cedulasLocales || []).map(normalizeCedula),
    ...(cedulasServidor || []).map(normalizeCedula)
  ].filter(Boolean));

  const patientMap = new Map(localPatients.map(row => [row.id, row]));
  const consultationMap = new Map(localConsultations.map(row => [row.id, row]));
  const saleMap = new Map(localSales.map(row => [row.id, row]));
  const nextPatients = [];
  const nextConsultations = [];
  const nextSales = [];
  const remoteRecords = [];
  const archivedRemoteIds = [];

  for (const row of rows || []) {
    const consultationId = row.id;
    const cedulaFila = normalizeCedula(row.cedula);

    if (archivada(row) || (cedulaFila && cedulasBloqueadas.has(cedulaFila))) {
      archivedRemoteIds.push(`remote:${consultationId}`);
      continue;
    }

    const patientId = row.paciente_id || row.patient_id;
    const localPatient = patientMap.get(patientId);
    const localConsultation = consultationMap.get(consultationId);

    if (localConsultation && archivada(localConsultation)) {
      archivedRemoteIds.push(`remote:${consultationId}`);
      continue;
    }

    if (patientId && (!localPatient || localPatient.syncStatus !== 'pending')) {
      nextPatients.push({
        id: patientId, cedula: row.cedula, nombre: row.nombre, telefono: row.telefono,
        correo: row.correo, fecha_nacimiento: row.fecha_nacimiento,
        antecedentes: row.antecedentes, alias: row.alias,
        syncStatus: 'synced', updatedAt: nowIso()
      });
    }

    if (!localConsultation || localConsultation.syncStatus !== 'pending') {
      nextConsultations.push({
        ...row, id: consultationId, patientId, fecha: row.fecha,
        syncVersion: versionDesdeFila(row),
        syncStatus: 'synced', updatedAt: nowIso()
      });
    }

    if (row.pedido_id) {
      const localSale = saleMap.get(row.pedido_id);
      if (!localSale || localSale.syncStatus !== 'pending') {
        nextSales.push({
          ...row,
          ...camposComboConservados(localSale, row),
          id: row.pedido_id, patientId, consultationId,
          fecha: row.fecha_venta || row.fecha, abono: row.abono || '0',
          version: versionVentaDesdeFila(row),
          syncStatus: 'synced', updatedAt: nowIso()
        });
      }
    }
    remoteRecords.push({
      ...row,
      id: `remote:${row.id}`,
      kind: 'historial',
      syncVersion: versionDesdeFila(row),
      updatedAt: nowIso()
    });
  }

  await localDb.transaction('rw', localDb.cache, localDb.patients, localDb.consultations, localDb.sales, async () => {
    if (remoteRecords.length > 0) await localDb.cache.bulkPut(remoteRecords);
    if (archivedRemoteIds.length > 0) await localDb.cache.bulkDelete(archivedRemoteIds);
    if (nextPatients.length > 0) await localDb.patients.bulkPut(nextPatients);
    if (nextConsultations.length > 0) await localDb.consultations.bulkPut(nextConsultations);
    if (nextSales.length > 0) await localDb.sales.bulkPut(nextSales);
  });
};

/**
 * Aplica UNA fila del historial que llego del servidor (evento de Realtime).
 *
 * Reutiliza exactamente las mismas reglas que cacheServerHistorialImpl, pero
 * para una sola fila: es lo que permite actualizar la pantalla en segundos sin
 * volver a descargar las 20.000 consultas.
 *
 * Garantias:
 *   - Nunca pisa trabajo local con syncStatus 'pending'.
 *   - Nunca retrocede una consulta a una version anterior (eventos atrasados).
 *   - Respeta las cedulas archivadas en cualquier equipo.
 *   - Si la consulta esta archivada, borra su copia remota y no la revive.
 *
 * @returns {Promise<{aplicada: boolean, motivo?: string}>}
 */
export const aplicarFilaHistorialImpl = async row => {
  const consultationId = row?.id ? String(row.id).replace(/^remote:/, '') : '';
  if (!consultationId) return { aplicada: false, motivo: 'fila sin id' };

  const patientId = row.paciente_id || row.patient_id || null;
  const cedulaFila = normalizeCedula(row.cedula);

  const [cedulasLocales, cedulasServidor, localConsultation, localPatient, localSale] = await Promise.all([
    getMeta('cedulasArchivadas', []),
    getMeta('cedulasArchivadasServidor', []),
    localDb.consultations.get(consultationId),
    patientId ? localDb.patients.get(patientId) : Promise.resolve(null),
    row.pedido_id ? localDb.sales.get(row.pedido_id) : Promise.resolve(null)
  ]);

  const cedulasBloqueadas = new Set(
    [...(cedulasLocales || []), ...(cedulasServidor || [])]
      .map(normalizeCedula)
      .filter(Boolean)
  );

  if (
    archivada(row)
    || (cedulaFila && cedulasBloqueadas.has(cedulaFila))
    || (localConsultation && archivada(localConsultation))
  ) {
    await localDb.cache.delete(`remote:${consultationId}`);
    return { aplicada: false, motivo: 'archivada' };
  }

  const syncVersion = versionDesdeFila(row);

  // Un evento puede llegar desordenado o despues de que este equipo ya tenga
  // una version mas nueva. En ese caso no se retrocede el dato.
  const versionLocal = Number(localConsultation?.syncVersion);
  if (syncVersion !== null && Number.isFinite(versionLocal) && versionLocal > syncVersion) {
    return { aplicada: false, motivo: 'evento atrasado' };
  }

  const escribirPaciente = Boolean(patientId)
    && (!localPatient || localPatient.syncStatus !== 'pending');
  const escribirConsulta = !localConsultation || localConsultation.syncStatus !== 'pending';
  const escribirVenta = Boolean(row.pedido_id)
    && (!localSale || localSale.syncStatus !== 'pending');

  await localDb.transaction(
    'rw',
    localDb.cache, localDb.patients, localDb.consultations, localDb.sales,
    async () => {
      if (escribirPaciente) {
        await localDb.patients.put({
          id: patientId, cedula: row.cedula, nombre: row.nombre, telefono: row.telefono,
          correo: row.correo, fecha_nacimiento: row.fecha_nacimiento,
          antecedentes: row.antecedentes, alias: row.alias,
          syncStatus: 'synced', updatedAt: nowIso()
        });
      }

      if (escribirConsulta) {
        await localDb.consultations.put({
          ...row, id: consultationId, patientId, fecha: row.fecha,
          syncVersion, syncStatus: 'synced', updatedAt: nowIso()
        });
      }

      if (escribirVenta) {
        await localDb.sales.put({
          ...row,
          ...camposComboConservados(localSale, row),
          id: row.pedido_id, patientId, consultationId,
          fecha: row.fecha_venta || row.fecha, abono: row.abono || '0',
          version: versionVentaDesdeFila(row),
          syncStatus: 'synced', updatedAt: nowIso()
        });
      }

      await localDb.cache.put({
        ...row, id: `remote:${consultationId}`, kind: 'historial',
        syncVersion, updatedAt: nowIso()
      });
    }
  );

  return { aplicada: escribirPaciente || escribirConsulta || escribirVenta };
};

export const cacheServerCatalogImpl = async ({ inventory = [], prices = [] } = {}) => {
  await localDb.transaction('rw', localDb.inventory, localDb.prices, async () => {
    const [localInvList, localPriceList] = await Promise.all([
      localDb.inventory.toArray(),
      localDb.prices.toArray()
    ]);
    const localInvMap = new Map(localInvList.map(r => [r.id, r]));
    const localPriceMap = new Map(localPriceList.map(r => [r.id, r]));
    const ts = nowIso();

    const nextInv = [];
    for (const row of inventory) {
      const local = localInvMap.get(row.id);
      if (!local || local.syncStatus !== 'pending') {
        nextInv.push({ ...row, syncStatus: 'synced', updatedAt: ts });
      }
    }
    if (nextInv.length > 0) await localDb.inventory.bulkPut(nextInv);

    const nextPrices = [];
    for (const row of prices) {
      const local = localPriceMap.get(row.id);
      if (!local || local.syncStatus !== 'pending') {
        nextPrices.push({ ...row, syncStatus: 'synced', updatedAt: ts });
      }
    }
    if (nextPrices.length > 0) await localDb.prices.bulkPut(nextPrices);
  });

  const [inventarioActual, sales, saleItems] = await Promise.all([
    localDb.inventory.toArray(),
    localDb.sales.toArray(),
    localDb.saleItems.toArray()
  ]);
  const inventoryIndex = buildInventoryIndex(inventarioActual);
  const existingSaleIds = new Set(saleItems.map(item => item.saleId));
  const newSaleItems = [];

  for (const sale of sales) {
    if (existingSaleIds.has(sale.id)) continue;
    const tieneItemsExplicitos = Array.isArray(sale.items) && sale.items.length > 0;
    const frameCode = safeString(sale.codigo_armazon).trim();
    const tieneArmazonInventario = Boolean(frameCode && frameCode !== '2905');
    const tieneAccesorio = safeString(sale.accesorio_id).trim() !== '';
    if (!tieneItemsExplicitos && !tieneArmazonInventario && !tieneAccesorio) continue;

    const items = await deriveItems(sale);
    for (const item of items) {
      const producto = await locateInventory(item, inventoryIndex).catch(() => null);
      if (!producto) continue;
      newSaleItems.push({
        id: createUuid(), saleId: sale.id, inventoryId: producto.id,
        quantity: item.quantity, price: producto.precio, code: producto.codigo,
        syncStatus: 'synced'
      });
    }
  }

  if (newSaleItems.length > 0) {
    await localDb.transaction('rw', localDb.saleItems, async () => {
      await localDb.saleItems.bulkPut(newSaleItems);
    });
  }
};

// Lectura directa del almacen de la version anterior de la app: localforage
// guardaba en IndexedDB 'VerMasOpticaDB' / 'datos_offline', el valor tal cual
// bajo cada clave. Leyendolo con IndexedDB puro desaparece la dependencia
// (peso del bundle) y no hay que mantener instalada una libreria solo para
// una migracion que corre una vez y ya casi nunca encuentra nada.
const leerBovedaLegacy = llave => new Promise(resolver => {
  if (typeof indexedDB === 'undefined') return resolver(null);
  let apertura;
  try {
    apertura = indexedDB.open('VerMasOpticaDB');
  } catch {
    return resolver(null);
  }
  apertura.onupgradeneeded = evento => {
    // La base vieja NO existe: se aborta la creacion para no dejar girando
    // una 'VerMasOpticaDB' vacia (el abort hace fallar el open y cae en
    // onerror, que resuelve null).
    evento.target.transaction?.abort();
  };
  apertura.onblocked = () => resolver(null);
  apertura.onerror = () => resolver(null);
  apertura.onsuccess = () => {
    const db = apertura.result;
    try {
      if (!db.objectStoreNames.contains('datos_offline')) {
        db.close();
        return resolver(null);
      }
      const lectura = db.transaction('datos_offline', 'readonly').objectStore('datos_offline').get(llave);
      lectura.onsuccess = () => { db.close(); resolver(lectura.result ?? null); };
      lectura.onerror = () => { db.close(); resolver(null); };
    } catch {
      db.close();
      resolver(null);
    }
  };
});

export const importLegacyCacheImpl = async () => {
  if (await getMeta('legacyCacheImported', false)) return;
  const [legacyHistorial, legacyInventory, legacyPrices] = await Promise.all([
    leerBovedaLegacy('backup_historial'),
    leerBovedaLegacy('backup_inventario'),
    leerBovedaLegacy('backup_precios')
  ]);

  try {
    await localDb.transaction('rw', localDb.patients, localDb.consultations, localDb.sales, localDb.inventory, localDb.prices, async () => {
      for (const row of legacyHistorial || []) {
        if (!row?.id) continue;
        const patientId = row.paciente_id || row.patient_id;
        if (patientId && !(await localDb.patients.get(patientId))) {
          await localDb.patients.put({
            id: patientId, cedula: row.cedula, nombre: row.nombre, telefono: row.telefono,
            correo: row.correo, fecha_nacimiento: row.fecha_nacimiento,
            antecedentes: row.antecedentes, alias: row.alias,
            syncStatus: 'synced', updatedAt: nowIso()
          });
        }
        if (!(await localDb.consultations.get(row.id))) {
          await localDb.consultations.put({
            ...row, id: row.id, patientId, fecha: row.fecha,
            syncStatus: 'synced', updatedAt: nowIso()
          });
        }
        if (row.pedido_id && !(await localDb.sales.get(row.pedido_id))) {
          await localDb.sales.put({
            ...row, id: row.pedido_id, patientId, consultationId: row.id,
            fecha: row.fecha_venta || row.fecha, abono: row.abono || '0',
            syncStatus: 'synced', updatedAt: nowIso()
          });
        }
      }
      for (const row of legacyInventory || []) {
        const id = Number(row.id);
        if (Number.isFinite(id) && !(await localDb.inventory.get(id))) {
          await localDb.inventory.put({ ...row, id, syncStatus: 'synced', updatedAt: nowIso() });
        }
      }
      for (const row of legacyPrices || []) {
        const id = Number(row.id);
        if (Number.isFinite(id) && !(await localDb.prices.get(id))) {
          await localDb.prices.put({ ...row, id, syncStatus: 'synced', updatedAt: nowIso() });
        }
      }
    });
  } catch (error) {
    await setMeta('legacyCacheImported', true);
    console.warn('[migracion] no se pudo importar el cache antiguo; se marcara como hecho:', error);
    return;
  }

  await setMeta('legacyCacheImported', true);
};

export const obtenerSnapshotLocal = async () => {
  const [patients, consultations, sales, payments, inventory, prices, outbox, cache] = await Promise.all([
    localDb.patients.toArray(), localDb.consultations.toArray(), localDb.sales.toArray(),
    localDb.payments.toArray(), localDb.inventory.toArray(),
    localDb.prices.toArray(), localDb.outbox.toArray(), localDb.cache.toArray()
  ]);

  const cedulasVivas = new Set(
    consultations.filter(c => !archivada(c)).map(c => normalizeCedula(c.cedula)).filter(Boolean)
  );
  const soloArchivadas = consultations
    .filter(c => archivada(c))
    .map(c => normalizeCedula(c.cedula))
    .filter(cedula => cedula && !cedulasVivas.has(cedula));

  const cedulasArchivadas = new Set([
    ...(await getMeta('cedulasArchivadas', [])).map(normalizeCedula),
    ...(await getMeta('cedulasArchivadasServidor', [])).map(normalizeCedula),
    ...soloArchivadas
  ].filter(Boolean));

  const patientById = new Map(patients.map(row => [row.id, row]));
  const saleById = new Map(sales.map(row => [row.id, row]));
  const saleByConsultation = new Map(
    sales.filter(row => row.consultationId).map(row => [String(row.consultationId).replace(/^remote:/, ''), row])
  );
  const paymentsBySale = new Map();
  for (const payment of payments) {
    const lista = paymentsBySale.get(payment.saleId);
    if (lista) lista.push(payment);
    else paymentsBySale.set(payment.saleId, [payment]);
  }

  // Todas las consultas clínicas locales reales (CON FECHA Y HORA COMPLETAS)
  const localHistorial = consultations
    .filter(row => !row.archivedAt && !row.archived_at)
    .filter(row => {
      const cedula = normalizeCedula(row.cedula);
      return !(cedula && cedulasArchivadas.has(cedula));
    })
    .map(consultation => {
      const cleanConsultationId = String(consultation.id).replace(/^remote:/, '');
      const patient = patientById.get(consultation.patientId) || {};
      const sale = saleByConsultation.get(cleanConsultationId) || null;
      const salePayments = sale ? (paymentsBySale.get(sale.id) || []) : [];
      const ventaAnulada = Boolean(sale) && safeString(sale.estado).trim() === 'Anulado';
      const abonoCalculado = sale 
        ? safeNum(sale.abono || salePayments.reduce((sum, payment) => sum + safeNum(payment.monto), 0)) 
        : 0;
      const abono = ventaAnulada ? 0 : abonoCalculado;

      return {
        ...patient, ...consultation, ...(sale || {}),
        id: cleanConsultationId, patient_id: patient.id, paciente_id: patient.id,
        pedido_id: sale?.id || '', fecha_venta: sale?.fecha || null,
        fecha: consultation.fecha || sale?.fecha || nowIso().slice(0, 10),
        abono: String(abono || 0), syncStatus: sale?.syncStatus || consultation.syncStatus || 'synced'
      };
    });

  // Excluimos tanto las consultas archivadas como las que ya estan en `consultations`:
  // `cacheServerHistorial` escribe en ambas tablas, asi que no filtrarlas duplicaba
  // cada consulta sincronizada y dejaba el prefijo `remote:` expuesto en la interfaz.
  const idsConsultasLocales = new Set(
    consultations.map(c => String(c.id).replace(/^remote:/, ''))
  );
  const remoteHistorial = cache
    .filter(row => row.kind === 'historial' && !archivada(row))
    .filter(row => !idsConsultasLocales.has(String(row.id).replace(/^remote:/, '')))
    .filter(row => {
      const cedula = normalizeCedula(row.cedula);
      return !(cedula && cedulasArchivadas.has(cedula));
    })
    .map(row => {
      const cleanId = String(row.id).replace(/^remote:/, '');
      const data = { ...row, id: cleanId };
      delete data.kind;
      delete data.updatedAt;
      data.syncStatus = 'synced';
      const localSale = (data.pedido_id && saleById.get(data.pedido_id)) || saleByConsultation.get(cleanId) || null;
      if (localSale) {
        const salePayments = paymentsBySale.get(localSale.id) || [];
        const ventaAnulada = safeString(localSale.estado).trim() === 'Anulado';
        const abonoCalculado = safeNum(
          localSale.abono || salePayments.reduce((sum, payment) => sum + safeNum(payment.monto), 0)
        );
        Object.assign(data, localSale, {
          id: cleanId,
          pedido_id: localSale.id,
          fecha_venta: localSale.fecha || data.fecha_venta || null,
          abono: String(ventaAnulada ? 0 : (abonoCalculado || 0)),
          syncStatus: localSale.syncStatus || 'synced'
        });
      }
      if (!safeString(data.pedido_id).trim() && safeNum(data.venta) <= 0) {
        data.estado = 'Ninguno';
      }
      return data;
    });

  // Orden estrictamente cronológico descendente (las consultas más recientes primero)
  const combined = [...localHistorial, ...remoteHistorial].sort((a, b) => String(b.fecha || '').localeCompare(String(a.fecha || '')));

  return {
    // Entregamos el array COMPLETO de todas las consultas históricas
    historial: combined,
    cedulasArchivadas: [...cedulasArchivadas],
    ventasArchivadas: sales
      .map(venta => ({ venta, patient: patientById.get(venta.patientId) || {} }))
      .filter(({ patient }) => {
        const cedula = normalizeCedula(patient.cedula);
        return cedula && cedulasArchivadas.has(cedula);
      })
      .map(({ venta, patient }) => ({
        ...patient,
        ...venta,
        id: venta.id,
        pedido_id: venta.pedido_id || venta.id,
        patient_id: patient.id,
        paciente_id: patient.id,
        cedula: patient.cedula,
        nombre: patient.nombre,
        fecha: venta.fecha,
        _pacienteArchivado: true
      })),
    inventory,
    prices,
    patients,
    consultations,
    sales,
    outbox,
    pendingCount: outbox.filter(row => row.status === 'pending' || row.status === 'failed').length,
    conflictCount: outbox.filter(row => row.status === 'conflict').length
  };
};