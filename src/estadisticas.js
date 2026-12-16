// ---------------------------------------------------------------------------
// ESTADISTICAS Y FILTRADOS DEL PANEL
// ---------------------------------------------------------------------------
// Todo lo que resume y filtra la pantalla de Pedidos/Stats. Son funciones PURAS:
// reciben las listas y el texto de busqueda y devuelven el resultado. No tocan
// el estado de React, asi que se prueban solas (ver estadisticas.test.js).
//
// No importan de './utilidades.js': ese archivo arrastra a Supabase (que necesita
// navegador) y con esto no se podria probar con `node --test`. Las utilidades son
// copias exactas y minimas.
// ---------------------------------------------------------------------------
import { calcularTotal, calcularSaldo } from './reglas.js';

const safeNum = valor => {
  const parsed = Number(valor);
  return Number.isFinite(parsed) ? parsed : 0;
};

const safeString = valor => {
  if (valor === null || valor === undefined) return '';
  try {
    return String(valor);
  } catch {
    return '';
  }
};

/**
 * El prefijo "AAAA-MM" con el que se decide si una venta es del mes actual.
 * Normalizado a la zona horaria del negocio (America/Guayaquil / UTC-5) si está disponible.
 */
export const prefijoDelMesActual = (fecha = new Date()) => {
  if (!(fecha instanceof Date) || Number.isNaN(fecha.getTime())) {
    fecha = new Date();
  }
  try {
    const formateador = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Guayaquil',
      year: 'numeric',
      month: '2-digit'
    });
    const partes = formateador.formatToParts(fecha);
    const anio = partes.find(p => p.type === 'year')?.value;
    const mes = partes.find(p => p.type === 'month')?.value;
    if (anio && mes) return `${anio}-${mes}`;
  } catch {
    /* Fallback estándar si el entorno no admite timeZone */
  }

  const anio = fecha.getFullYear();
  const mes = String(fecha.getMonth() + 1).padStart(2, '0');
  return `${anio}-${mes}`;
};

/**
 * Junta historial, ventas archivadas y ventas locales en UNA lista sin repetir.
 *
 * La pantalla de Pedidos mezcla las tres fuentes y una misma venta puede estar en
 * dos a la vez (el historial trae la consulta, la lista local trae la venta). Si
 * no se unificaran, cada venta se contaria dos veces: ingresos inflados.
 *
 * Se queda con la version que tenga el abono o el importe mas alto, que es la
 * version mas reciente.
 */
export const unificarPedidos = ({ historial = [], ventasArchivadas = [], ventasLocales = [] } = {}) => {
  const mapa = new Map();
  const fuentes = [...(historial || []), ...(ventasArchivadas || []), ...(ventasLocales || [])];

  fuentes.forEach((item, index) => {
    if (!item) return;
    const clave = safeString(item.pedido_id) || safeString(item.id) || `temp_${index}`;

    const v = safeNum(item.venta || item.total || item.precio_total);
    const ab = safeNum(item.abono);
    const tieneDatosVenta = Boolean(safeString(item.pedido_id).trim())
      || v > 0
      || ab > 0
      || safeString(item.codigo_armazon).trim() !== ''
      || safeString(item.accesorio_id).trim() !== '';

    if (!tieneDatosVenta) return;

    if (mapa.has(clave)) {
      const existente = mapa.get(clave);
      const itemPendiente = safeString(item.syncStatus).trim() === 'pending';
      const existentePendiente = safeString(existente.syncStatus).trim() === 'pending';
      const itemAnulado = safeString(item.estado).trim().toLowerCase() === 'anulado';
      const existenteAnulado = safeString(existente.estado).trim().toLowerCase() === 'anulado';

      if (existentePendiente && !itemPendiente) {
        // Nunca dejar que una copia sincronizada antigua pise un reembolso o anulacion local pendiente
        mapa.set(clave, { ...item, ...existente, venta: existente.venta, abono: existente.abono });
      } else if (itemPendiente && !existentePendiente) {
        mapa.set(clave, { ...existente, ...item, venta: v || existente.venta, abono: itemAnulado ? 0 : ab });
      } else if (itemAnulado && !existenteAnulado) {
        mapa.set(clave, { ...existente, ...item, venta: v || existente.venta, abono: 0 });
      } else if (!existenteAnulado && (ab > safeNum(existente.abono) || v > safeNum(existente.venta))) {
        mapa.set(clave, { ...existente, ...item, venta: v || existente.venta, abono: ab || existente.abono });
      }
    } else {
      const itemAnulado = safeString(item.estado).trim().toLowerCase() === 'anulado';
      mapa.set(clave, { ...item, venta: v, abono: itemAnulado ? 0 : ab });
    }
  });

  return Array.from(mapa.values());
};

/** Filtra los pedidos por nombre o cedula. Sin termino devuelve todos. */
export const filtrarPedidos = (pedidos, busqueda = '') => {
  const q = safeString(busqueda).toLowerCase();
  return (pedidos || []).filter(item => {
    if (!item) return false;
    if (!q) return true;
    return safeString(item.nombre).toLowerCase().includes(q)
      || safeString(item.cedula).includes(q);
  });
};

/** Filtra el tarifario por tipo de lente, material o rango de medida. */
export const filtrarTarifario = (listaPrecios, busqueda = '') => {
  const q = safeString(busqueda).toLowerCase();
  return (listaPrecios || []).filter(item => {
    if (!item) return false;
    return safeString(item.tipo_lente).toLowerCase().includes(q)
      || safeString(item.material).toLowerCase().includes(q)
      || safeString(item.rango_medida).toLowerCase().includes(q);
  });
};

/**
 * Las cifras del panel: ingresos, costos, utilidad y saldo pendiente.
 * Las ventas ANULADAS no cuentan para nada: no son ingresos.
 */
export const calcularEstadisticas = ({ pedidos = [], historial = [], mesActual = '' } = {}) => {
  try {
    let ventasMes = 0;
    let gastosMes = 0;
    let ventasTotal = 0;
    let gastosTotal = 0;
    let abonosPendientes = 0;
    const cedulasUnicas = new Set();

    (pedidos || []).forEach(p => {
      if (!p) return;
      const estado = safeString(p.estado).trim().toLowerCase();
      if (estado === 'anulado') return;

      const vFinal = calcularTotal(p.venta || p.total || 0, p.descuento || 0);
      const abonoReal = safeNum(p.abono);
      const saldo = calcularSaldo(p.venta || p.total || 0, p.descuento || 0, abonoReal);

      if (saldo > 0) {
        abonosPendientes += saldo;
      }

      const gastoFila = safeNum(p.costo_lunas_int) +
                        safeNum(p.costo_armazon_int) +
                        safeNum(p.costo_accesorio_int) +
                        safeNum(p.costo_tratamientos_int) +
                        safeNum(p.costo_varios_int);

      ventasTotal += vFinal;
      gastosTotal += gastoFila;

      const fechaRegistro = safeString(p.fecha_venta || p.fecha || p.created_at || '').slice(0, 7);
      if (fechaRegistro === mesActual) {
        ventasMes += vFinal;
        gastosMes += gastoFila;
      }

      const cedula = safeString(p.cedula).trim().toUpperCase();
      if (cedula && cedula !== '9999999999' && safeString(p.nombre).trim().toUpperCase() !== 'CONSUMIDOR FINAL') {
        cedulasUnicas.add(cedula);
      }
    });

    (historial || []).forEach(h => {
      const c = safeString(h?.cedula).trim().toUpperCase();
      if (c && c !== '9999999999' && safeString(h?.nombre).trim().toUpperCase() !== 'CONSUMIDOR FINAL') {
        cedulasUnicas.add(c);
      }
    });

    return {
      ventasMes: Number(ventasMes.toFixed(2)),
      gastosMes: Number(gastosMes.toFixed(2)),
      utilidadNeta: Number((ventasMes - gastosMes).toFixed(2)),
      ventasTotal: Number(ventasTotal.toFixed(2)),
      gastosTotal: Number(gastosTotal.toFixed(2)),
      utilidadTotal: Number((ventasTotal - gastosTotal).toFixed(2)),
      abonosPendientes: Number(abonosPendientes.toFixed(2)),
      totalPacientes: cedulasUnicas.size,
      total: (historial || []).length
    };
  } catch (err) {
    console.error('[estadisticas] Error calculando estadisticas:', err);
    return {
      ventasMes: 0, gastosMes: 0, utilidadNeta: 0,
      ventasTotal: 0, gastosTotal: 0, utilidadTotal: 0,
      abonosPendientes: 0, totalPacientes: 0, total: 0
    };
  }
};

/**
 * Desglose analitico por periodo (Mes actual, Anio actual e Historico) para el Dashboard.
 * Mantiene `calcularEstadisticas` intacto y expone ingresos netos (con descuento),
 * monto efectivamente cobrado, saldo por cobrar, consultas y ordenes de lentes vendidos.
 */
export const calcularAnaliticaPeriodos = ({ pedidos = [], historial = [], mesActual = '' } = {}) => {
  const vacio = {
    ingresosMes: 0, cobradoMes: 0, porCobrarMes: 0, consultasMes: 0, lentesVendidosMes: 0,
    ingresosAnio: 0, cobradoAnio: 0, porCobrarAnio: 0, consultasAnio: 0, lentesVendidosAnio: 0,
    ingresosTotales: 0, totalCobrado: 0, porCobrar: 0, totalConsultas: 0, lentesVendidos: 0
  };

  try {
    const prefijoMes = safeString(mesActual).trim() || prefijoDelMesActual();
    const prefijoAnio = prefijoMes.slice(0, 4);
    const acum = { ...vacio };

    (pedidos || []).forEach(p => {
      if (!p) return;
      const estado = safeString(p.estado).trim().toLowerCase();
      if (estado === 'anulado') return;

      const bruto = p.venta !== undefined && p.venta !== null && safeString(p.venta).trim() !== ''
        ? p.venta
        : (p.total ?? p.precio_total ?? 0);
      const totalNeto = calcularTotal(bruto, p.descuento || 0);
      const abonoReal = Math.max(0, safeNum(p.abono));
      const cobrado = Math.min(totalNeto, abonoReal);
      const saldo = calcularSaldo(bruto, p.descuento || 0, abonoReal);

      const esLente = Boolean(
        safeString(p.tipo_lente).trim()
        || safeString(p.material_lente).trim()
        || safeString(p.codigo_armazon).trim()
        || safeString(p.combo_id).trim()
      );

      const fecha = safeString(p.fecha_venta || p.fecha || p.created_at || '').trim();
      const esMes = Boolean(prefijoMes) && fecha.slice(0, 7) === prefijoMes;
      const esAnio = Boolean(prefijoAnio) && fecha.slice(0, 4) === prefijoAnio;

      acum.ingresosTotales += totalNeto;
      acum.totalCobrado += cobrado;
      acum.porCobrar += saldo;
      if (esLente) acum.lentesVendidos += 1;

      if (esAnio) {
        acum.ingresosAnio += totalNeto;
        acum.cobradoAnio += cobrado;
        acum.porCobrarAnio += saldo;
        if (esLente) acum.lentesVendidosAnio += 1;
      }

      if (esMes) {
        acum.ingresosMes += totalNeto;
        acum.cobradoMes += cobrado;
        acum.porCobrarMes += saldo;
        if (esLente) acum.lentesVendidosMes += 1;
      }
    });

    const consultasVistas = new Set();
    (historial || []).forEach((h, idx) => {
      if (!h || h.archived_at || h.archivedAt) return;
      if (safeString(h.nombre).trim().toUpperCase() === 'CONSUMIDOR FINAL') return;
      const id = safeString(h.id).replace(/^remote:/, '').trim() || `idx_${idx}`;
      if (consultasVistas.has(id)) return;
      consultasVistas.add(id);

      const fecha = safeString(h.fecha || h.created_at || '').trim();
      acum.totalConsultas += 1;
      if (prefijoAnio && fecha.slice(0, 4) === prefijoAnio) acum.consultasAnio += 1;
      if (prefijoMes && fecha.slice(0, 7) === prefijoMes) acum.consultasMes += 1;
    });

    return {
      ingresosMes: Number(acum.ingresosMes.toFixed(2)),
      cobradoMes: Number(acum.cobradoMes.toFixed(2)),
      porCobrarMes: Number(acum.porCobrarMes.toFixed(2)),
      consultasMes: acum.consultasMes,
      lentesVendidosMes: acum.lentesVendidosMes,
      ingresosAnio: Number(acum.ingresosAnio.toFixed(2)),
      cobradoAnio: Number(acum.cobradoAnio.toFixed(2)),
      porCobrarAnio: Number(acum.porCobrarAnio.toFixed(2)),
      consultasAnio: acum.consultasAnio,
      lentesVendidosAnio: acum.lentesVendidosAnio,
      ingresosTotales: Number(acum.ingresosTotales.toFixed(2)),
      totalCobrado: Number(acum.totalCobrado.toFixed(2)),
      porCobrar: Number(acum.porCobrar.toFixed(2)),
      totalConsultas: acum.totalConsultas,
      lentesVendidos: acum.lentesVendidos
    };
  } catch (err) {
    console.error('[estadisticas] Error calculando analitica por periodos:', err);
    return vacio;
  }
};

/**
 * Calcula la tasa de conversion Clinica -> Venta (pacientes con refraccion que
 * compran lentes en la optica) y detecta armazones estancados sin rotacion (>90 dias).
 */
export const calcularConversionYRotacion = ({
  pedidos = [],
  historial = [],
  inventario = [],
  mesActual = '',
  hoy = ''
} = {}) => {
  const prefijoMes = safeString(mesActual).trim() || prefijoDelMesActual();
  const fechaHoy = /^\d{4}-\d{2}-\d{2}$/.test(safeString(hoy).slice(0, 10))
    ? safeString(hoy).slice(0, 10)
    : (() => {
        const d = new Date();
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      })();
  const tHoy = Date.parse(`${fechaHoy}T12:00:00Z`);

  const diasHastaHoy = iso => {
    const f = safeString(iso).slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(f) || Number.isNaN(tHoy)) return null;
    const t = Date.parse(`${f}T12:00:00Z`);
    return Number.isNaN(t) ? null : Math.round((tHoy - t) / 86400000);
  };

  const clavePaciente = fila => {
    const c = safeString(fila?.cedula).trim().toUpperCase();
    if (c && c !== '9999999999') return `C:${c}`;
    const n = safeString(fila?.nombre).trim().toUpperCase();
    return n && n !== 'CONSUMIDOR FINAL' ? `N:${n}` : '';
  };

  const compradoresTotal = new Set();
  const compradoresMes = new Set();
  const ultimaVentaArmazon = new Map();
  let ventasConArmazon = 0;

  for (const p of pedidos || []) {
    if (!p || safeString(p.estado).trim().toLowerCase() === 'anulado') continue;
    const clave = clavePaciente(p);
    const fecha = safeString(p.fecha_venta || p.fecha || p.created_at).slice(0, 10);
    if (clave) {
      compradoresTotal.add(clave);
      if (prefijoMes && fecha.slice(0, 7) === prefijoMes) compradoresMes.add(clave);
    }
    const cod = safeString(p.codigo_armazon).trim().toUpperCase();
    if (cod && cod !== '2905') {
      ventasConArmazon += 1;
      const previa = ultimaVentaArmazon.get(cod) || '';
      if (fecha && fecha > previa) ultimaVentaArmazon.set(cod, fecha);
    }
  }

  const examinadosTotal = new Set();
  const examinadosMes = new Set();

  for (const h of historial || []) {
    if (!h || h.archived_at || h.archivedAt) continue;
    const clave = clavePaciente(h);
    if (!clave) continue;
    const tieneRx = Boolean(
      safeString(h.esfera_od).trim() || safeString(h.cilindro_od).trim() ||
      safeString(h.esfera_oi).trim() || safeString(h.cilindro_oi).trim()
    );
    if (!tieneRx) continue;
    examinadosTotal.add(clave);
    const fecha = safeString(h.fecha || h.created_at).slice(0, 10);
    if (prefijoMes && fecha.slice(0, 7) === prefijoMes) examinadosMes.add(clave);
    if (safeString(h.pedido_id).trim()) {
      compradoresTotal.add(clave);
      if (prefijoMes && fecha.slice(0, 7) === prefijoMes) compradoresMes.add(clave);
    }
  }

  let convertidosTotal = 0;
  for (const c of examinadosTotal) if (compradoresTotal.has(c)) convertidosTotal += 1;
  let convertidosMes = 0;
  for (const c of examinadosMes) if (compradoresMes.has(c)) convertidosMes += 1;

  const tasaConversionTotal = examinadosTotal.size > 0
    ? Math.round((convertidosTotal / examinadosTotal.size) * 100)
    : 0;
  const tasaConversionMes = examinadosMes.size > 0
    ? Math.round((convertidosMes / examinadosMes.size) * 100)
    : 0;

  const armazonesEstancados = [];
  let capitalEstancado = 0;

  for (const item of inventario || []) {
    if (!item || item.archived_at || safeString(item.categoria) !== 'Armazon') continue;
    const stock = safeNum(item.stock);
    if (stock <= 0) continue;
    const cod = safeString(item.codigo).trim().toUpperCase();
    if (!cod) continue;

    const ultima = ultimaVentaArmazon.get(cod) || '';
    const diasSinVenta = ultima ? diasHastaHoy(ultima) : null;
    const fechaAlta = safeString(item.created_at || item.createdAt || item.updatedAt).slice(0, 10);
    const diasDesdeAlta = fechaAlta ? diasHastaHoy(fechaAlta) : null;

    const estancadoPorUltimaVenta = diasSinVenta !== null && diasSinVenta >= 90;
    const estancadoSinVentas = !ultima && ((diasDesdeAlta !== null && diasDesdeAlta >= 60) || (!fechaAlta && ventasConArmazon >= 5));

    if (estancadoPorUltimaVenta || estancadoSinVentas) {
      const precio = safeNum(item.precio);
      const valor = Number((stock * precio).toFixed(2));
      capitalEstancado += valor;
      armazonesEstancados.push({
        id: item.id,
        codigo: cod,
        descripcion: `${safeString(item.tipo_armazon) || 'Armazón'} ${safeString(item.material)}`.trim(),
        stock,
        precio,
        valor,
        diasSinRotar: diasSinVenta ?? diasDesdeAlta ?? 90,
        ultimaVenta: ultima || null
      });
    }
  }

  armazonesEstancados.sort((a, b) => b.valor - a.valor || b.diasSinRotar - a.diasSinRotar);

  return {
    examinadosMes: examinadosMes.size,
    convertidosMes,
    recetasSinCompraMes: Math.max(0, examinadosMes.size - convertidosMes),
    tasaConversionMes,
    examinadosTotal: examinadosTotal.size,
    convertidosTotal,
    recetasSinCompraTotal: Math.max(0, examinadosTotal.size - convertidosTotal),
    tasaConversionTotal,
    armazonesEstancados,
    capitalEstancado: Number(capitalEstancado.toFixed(2))
  };
};