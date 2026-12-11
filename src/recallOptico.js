// ---------------------------------------------------------------------------
// CRM OPTICO: RECORDATORIOS (RECALL ANUAL), ADAPTACION Y RECETAS SIN COMPRA
// ---------------------------------------------------------------------------
// Modulo puro sin dependencias de navegador ni Supabase para pruebas rapidas
// con `node --test`. Clasifica la cartera de pacientes en 4 oportunidades de
// seguimiento por WhatsApp y atencion clinica/comercial.
// ---------------------------------------------------------------------------
import { calcularTotal, calcularSaldo } from './reglas.js';

const aTexto = v => (v === null || v === undefined ? '' : String(v));
const aNumero = v => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

const normalizarClave = (cedula, nombre) => {
  const c = aTexto(cedula).trim().toUpperCase();
  if (c && c !== '9999999999') return `C:${c}`;
  const n = aTexto(nombre).trim().toUpperCase();
  return n && n !== 'CONSUMIDOR FINAL' ? `N:${n}` : '';
};

const diasEntreFechasISO = (desdeISO, hastaISO) => {
  const f1 = aTexto(desdeISO).slice(0, 10);
  const f2 = aTexto(hastaISO).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f1) || !/^\d{4}-\d{2}-\d{2}$/.test(f2)) return null;
  const t1 = Date.parse(`${f1}T12:00:00Z`);
  const t2 = Date.parse(`${f2}T12:00:00Z`);
  if (Number.isNaN(t1) || Number.isNaN(t2)) return null;
  return Math.round((t2 - t1) / 86400000);
};

export const formatearTelefonoWhatsAppEC = telefono => {
  const limpio = aTexto(telefono).replace(/\D/g, '');
  if (!limpio) return '';
  if (limpio.startsWith('593') && limpio.length >= 11) return limpio;
  if (limpio.startsWith('0') && limpio.length === 10) return `593${limpio.slice(1)}`;
  if (limpio.length === 9 && limpio.startsWith('9')) return `593${limpio}`;
  return limpio.length >= 10 ? limpio : '';
};

const tieneGraduacion = fila => Boolean(
  aTexto(fila?.esfera_od).trim() || aTexto(fila?.cilindro_od).trim() ||
  aTexto(fila?.esfera_oi).trim() || aTexto(fila?.cilindro_oi).trim()
);

const resumirRx = fila => {
  if (!tieneGraduacion(fila)) return 'Sin refracción registrada';
  const od = `${aTexto(fila.esfera_od) || '0.00'} / ${aTexto(fila.cilindro_od) || '0.00'}`;
  const oi = `${aTexto(fila.esfera_oi) || '0.00'} / ${aTexto(fila.cilindro_oi) || '0.00'}`;
  const add = aTexto(fila.adicion_od || fila.adicion_oi).trim();
  return `OD ${od} · OI ${oi}${add && aNumero(add) > 0 ? ` · ADD +${aNumero(add).toFixed(2)}` : ''}`;
};

export const clasificarSeguimientoPacientes = ({ historial = [], pedidos = [], hoy = '' } = {}) => {
  const fechaHoy = /^\d{4}-\d{2}-\d{2}$/.test(aTexto(hoy).slice(0, 10))
    ? aTexto(hoy).slice(0, 10)
    : new Date().toISOString().slice(0, 10);

  // 1) Ultima visita por paciente y fechas de compra recientes
  const ultimaVisitaPorPaciente = new Map();
  for (const h of historial || []) {
    if (!h || h.archived_at || h.archivedAt) continue;
    const nombre = aTexto(h.nombre).trim();
    if (!nombre || nombre.toUpperCase() === 'CONSUMIDOR FINAL') continue;
    const clave = normalizarClave(h.cedula, nombre);
    if (!clave) continue;
    const fecha = aTexto(h.fecha || h.created_at).slice(0, 10);
    if (!fecha) continue;
    const previa = ultimaVisitaPorPaciente.get(clave);
    if (!previa || fecha > previa.fecha || (fecha === previa.fecha && tieneGraduacion(h) && !tieneGraduacion(previa.raw))) {
      ultimaVisitaPorPaciente.set(clave, {
        clave,
        id: aTexto(h.id).replace(/^remote:/, '') || clave,
        cedula: aTexto(h.cedula).trim(),
        nombre,
        telefono: aTexto(h.telefono).trim(),
        fecha,
        tieneRx: tieneGraduacion(h),
        rxResumen: resumirRx(h),
        raw: h
      });
    }
  }

  const comprasRecientes60d = new Set();
  const adaptacionPostEntrega = [];
  const listosYPorCobrar = [];
  const pedidosVistos = new Set();

  for (const p of pedidos || []) {
    if (!p) continue;
    const estado = aTexto(p.estado).trim();
    const estLow = estado.toLowerCase();
    if (estLow === 'anulado') continue;

    const pid = aTexto(p.pedido_id || p.id).trim();
    if (pid) {
      if (pedidosVistos.has(pid)) continue;
      pedidosVistos.add(pid);
    }

    const nombre = aTexto(p.nombre).trim();
    const clavePac = normalizarClave(p.cedula, nombre);
    const fechaPedido = aTexto(p.fecha_venta || p.fecha || p.created_at).slice(0, 10);
    const dias = diasEntreFechasISO(fechaPedido, fechaHoy);

    if (clavePac && (dias === null || dias <= 60)) {
      comprasRecientes60d.add(clavePac);
    }

    const bruto = p.venta !== undefined && p.venta !== null && aTexto(p.venta).trim() !== ''
      ? p.venta
      : (p.total ?? p.precio_total ?? 0);
    const total = calcularTotal(bruto, p.descuento || 0);
    const abono = aNumero(p.abono);
    const saldo = calcularSaldo(bruto, p.descuento || 0, abono);
    const tel = aTexto(p.telefono).trim() || ultimaVisitaPorPaciente.get(clavePac)?.telefono || '';

    // Listos para retiro o con saldo pendiente (excluyendo consumidor final sin nombre)
    const esListo = estLow.includes('listo') || estLow.includes('terminado');
    if ((esListo || saldo > 0.01) && nombre.toUpperCase() !== 'CONSUMIDOR FINAL') {
      const msg = esListo
        ? `Hola ${nombre}, le saludamos de VER+ ÓPTICA. Sus lentes ya están listos para entrega${saldo > 0.01 ? ` (saldo pendiente: $${saldo.toFixed(2)})` : ''}. ¡Le esperamos!`
        : `Hola ${nombre}, le saludamos de VER+ ÓPTICA respecto a su pedido óptico (${estado || 'En proceso'}). Recordamos su saldo pendiente de $${saldo.toFixed(2)}. Quedamos a las órdenes.`;

      listosYPorCobrar.push({
        id: `retiro-${pid || clavePac}`,
        pedidoId: pid,
        cedula: aTexto(p.cedula).trim(),
        nombre,
        telefono: tel,
        fecha: fechaPedido,
        estado: estado || 'En laboratorio',
        total,
        saldo,
        esListo,
        detalle: `${aTexto(p.tipo_lente) || 'Pedido óptico'}${p.codigo_armazon ? ` · Armazón ${p.codigo_armazon}` : ''}`,
        mensajeWhatsApp: msg,
        raw: p
      });
    }

    // Seguimiento de adaptacion: entregados hace 5-30 dias con multifocal o medida alta
    const tipoLow = aTexto(p.tipo_lente).toLowerCase();
    const esMultifocal = tipoLow.includes('progresivo') || tipoLow.includes('bifocal') || tipoLow.includes('ocupacional');
    const maxPotencia = Math.max(
      Math.abs(aNumero(p.esfera_od)), Math.abs(aNumero(p.esfera_oi)),
      Math.abs(aNumero(p.cilindro_od)), Math.abs(aNumero(p.cilindro_oi))
    );
    if (estLow === 'entregado' && dias !== null && dias >= 5 && dias <= 30 && (esMultifocal || maxPotencia >= 3) && nombre.toUpperCase() !== 'CONSUMIDOR FINAL') {
      adaptacionPostEntrega.push({
        id: `adapt-${pid || clavePac}`,
        cedula: aTexto(p.cedula).trim(),
        nombre,
        telefono: tel,
        fecha: fechaPedido,
        diasDesdeEntrega: dias,
        tipoLente: aTexto(p.tipo_lente) || 'Graduación especial',
        rxResumen: resumirRx(p),
        mensajeWhatsApp: `Hola ${nombre}, le escribimos de VER+ ÓPTICA para saber cómo se ha sentido con la adaptación de sus nuevos lentes (${aTexto(p.tipo_lente) || 'ópticos'}). Recuerde que cuenta con ajuste y revisión sin costo.`,
        raw: p
      });
    }
  }

  const recallAnual = [];
  const recetasSinCompra = [];

  for (const v of ultimaVisitaPorPaciente.values()) {
    const dias = diasEntreFechasISO(v.fecha, fechaHoy);
    if (dias === null) continue;

    if (dias >= 330) {
      const meses = Math.max(11, Math.round(dias / 30.4));
      recallAnual.push({
        id: `anual-${v.id}`,
        cedula: v.cedula,
        nombre: v.nombre,
        telefono: v.telefono,
        ultimaFecha: v.fecha,
        diasTranscurridos: dias,
        mesesTranscurridos: meses,
        rxResumen: v.rxResumen,
        mensajeWhatsApp: `Hola ${v.nombre}, le saludamos de VER+ ÓPTICA. Han pasado ${meses} meses desde su última evaluación visual (${v.fecha}). Le invitamos a agendar su control optométrico anual para cuidar su salud visual.`,
        raw: v.raw
      });
    } else if (v.tieneRx && dias >= 0 && dias <= 60 && !comprasRecientes60d.has(v.clave) && !aTexto(v.raw?.pedido_id).trim()) {
      recetasSinCompra.push({
        id: `oport-${v.id}`,
        cedula: v.cedula,
        nombre: v.nombre,
        telefono: v.telefono,
        fecha: v.fecha,
        diasDesdeExamen: dias,
        rxResumen: v.rxResumen,
        mensajeWhatsApp: `Hola ${v.nombre}, le saludamos de VER+ ÓPTICA. Su receta optométrica del ${v.fecha} está registrada; contamos con promociones en armazones y lunas antirreflejo para elaborar sus lentes cuando guste.`,
        raw: v.raw
      });
    }
  }

  recallAnual.sort((a, b) => b.diasTranscurridos - a.diasTranscurridos);
  recetasSinCompra.sort((a, b) => a.diasDesdeExamen - b.diasDesdeExamen);
  adaptacionPostEntrega.sort((a, b) => a.diasDesdeEntrega - b.diasDesdeEntrega);
  listosYPorCobrar.sort((a, b) => Number(b.esListo) - Number(a.esListo) || b.saldo - a.saldo);

  return {
    recallAnual,
    adaptacionPostEntrega,
    recetasSinCompra,
    listosYPorCobrar,
    totalAccionables: recallAnual.length + adaptacionPostEntrega.length + recetasSinCompra.length + listosYPorCobrar.filter(x => x.esListo).length
  };
};
