import { useState, useMemo, useEffect } from 'react';
import { safeString, safeNum, comprimirImagen } from './utilidades';
import { neutralizarFormula } from './escape';
import { hoyISO } from './fichaClinica';
import { mostrarAviso } from './avisos';
import { validarCobroSobreVenta, validarVentaParaCambiarEstado, mensajeConfirmarEntrega } from './cobros';
import { supabase } from './supabaseClient';
import { localDb, createUuid as generarId, nowIso } from './localDb';
import { cambiarEstadoVentaLocal, registrarPagoLocal, guardarAdjuntoLocal } from './localRepository';
import { sincronizarAhora } from './syncEngine';
import { calcularTotal, calcularSaldo } from './reglas';
import { contarSoloLocales } from './estadoSincronizacion';
import { cuandoSube } from './avisosSync';
import { CLAVE_COTIZACIONES_LOCAL } from './PedidosForm';
import BotonComprobante from './BotonComprobante';
import { IconoPedidos, IconoDescargar, IconoMas } from './componentes/Iconos.jsx';

const CLAVE_MOVIMIENTOS_CAJA_LOCAL = 'vermas_movimientos_caja_v1';

const formatearContador = (num) => {
  if (num > 9999) return `${(num / 1000).toFixed(1).replace('.0', '')}k`;
  if (num > 999) return '999+';
  return String(num);
};

function fechaOffsetISO(diasOffset) {
  const d = new Date();
  d.setDate(d.getDate() + diasOffset);
  return d.toISOString().slice(0, 10);
}

export default function PedidosLista({
  crearVentaDirecta, busqueda, setBusqueda, pedidosFiltrados = [],
  imprimirRecibo, imprimirOrdenTrabajo, cancelarPedido, abrirPedido,
  refrescarDatos, esAdmin = false, sinSesion = false, confirmar, onIrACaja
}) {
  const [abonosRapidos, setAbonosRapidos] = useState({});
  const [formasPagoRapidas, setFormasPagoRapidas] = useState({});
  const [comprobantesRapidos, setComprobantesRapidos] = useState({});
  const [subiendoId, setSubiendoId] = useState(null);
  const [procesandoCobroId, setProcesandoCobroId] = useState(null);
  const [clavesPago, setClavesPago] = useState({});

  const [cotizaciones, setCotizaciones] = useState(() => {
    try {
      const raw = window.localStorage.getItem(CLAVE_COTIZACIONES_LOCAL);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  const [seccionPrincipal, setSeccionPrincipal] = useState('ventas');
  const [movimientosCaja, setMovimientosCaja] = useState(() => {
    try {
      const raw = window.localStorage.getItem(CLAVE_MOVIMIENTOS_CAJA_LOCAL);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [modalMovimiento, setModalMovimiento] = useState(false);
  const [tipoMovimiento, setTipoMovimiento] = useState('Retiro de efectivo');
  const [conceptoMovimiento, setConceptoMovimiento] = useState('');
  const [montoMovimiento, setMontoMovimiento] = useState('');

  const [modalAyuda, setModalAyuda] = useState(false);

  const [anulandoIds, setAnulandoIds] = useState(new Set());

  const [filtroTab, setFiltroTab] = useState('Activos');
  const [rangoFecha, setRangoFecha] = useState('historico');
  const [periodoHistorico, setPeriodoHistorico] = useState('todo');
  const [fechaDesde, setFechaDesde] = useState('');
  const [fechaHasta, setFechaHasta] = useState('');
  const [filtroVendedor, setFiltroVendedor] = useState('todos');
  const [filtroFormaPago, setFiltroFormaPago] = useState('todas');

  useEffect(() => {
    localDb.meta.get(CLAVE_MOVIMIENTOS_CAJA_LOCAL)
      .then((row) => {
        if (Array.isArray(row?.value) && row.value.length > 0) {
          setMovimientosCaja(row.value);
          window.localStorage.setItem(CLAVE_MOVIMIENTOS_CAJA_LOCAL, JSON.stringify(row.value));
        }
      })
      .catch(() => {});
  }, []);

  const vendedoresDisponibles = useMemo(() => {
    const setV = new Set();
    for (const p of pedidosFiltrados || []) {
      const v = safeString(p?.vendedor || p?.atendido_por || p?.usuario_nombre).trim();
      if (v) setV.add(v);
    }
    return Array.from(setV);
  }, [pedidosFiltrados]);

  const hayFiltrosActivos =
    filtroVendedor !== 'todos' ||
    filtroFormaPago !== 'todas' ||
    periodoHistorico !== 'todo' ||
    Boolean(fechaDesde) ||
    Boolean(fechaHasta) ||
    Boolean(safeString(busqueda).trim());

  const quitarFiltros = () => {
    setFiltroVendedor('todos');
    setFiltroFormaPago('todas');
    setPeriodoHistorico('todo');
    setFechaDesde('');
    setFechaHasta('');
    setFiltroTab('Todas');
    if (typeof setBusqueda === 'function') setBusqueda('');
  };

  const registrarMovimientoCaja = async (e) => {
    e.preventDefault();
    const monto = safeNum(montoMovimiento);
    const concepto = safeString(conceptoMovimiento).trim();
    if (!concepto) return mostrarAviso('Escribe el concepto del movimiento.', 'warning');
    if (!(monto > 0)) return mostrarAviso('Ingresa un monto mayor a 0.', 'warning');

    const horaStr = new Date().toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit' });
    const nuevoMov = {
      id: generarId(),
      tipo: tipoMovimiento,
      concepto,
      monto,
      fecha: hoyISO(),
      hora: horaStr,
      creado_en: nowIso(),
    };
    const actualizada = [nuevoMov, ...movimientosCaja];
    setMovimientosCaja(actualizada);
    try {
      window.localStorage.setItem(CLAVE_MOVIMIENTOS_CAJA_LOCAL, JSON.stringify(actualizada));
    } catch {
      // Silencioso
    }
    await localDb.meta.put({ key: CLAVE_MOVIMIENTOS_CAJA_LOCAL, value: actualizada, updatedAt: nowIso() }).catch(() => {});

    setConceptoMovimiento('');
    setMontoMovimiento('');
    setModalMovimiento(false);
    mostrarAviso('Movimiento de caja registrado.', 'success');
  };

  const manejarCambioAbono = (id, valor) => setAbonosRapidos(prev => ({ ...prev, [id]: valor }));
  const manejarCambioFormaPago = (id, valor) => setFormasPagoRapidas(prev => ({ ...prev, [id]: valor }));
  const manejarCambioArchivo = (id, archivo) => setComprobantesRapidos(prev => ({ ...prev, [id]: archivo }));

  const retomarCotizacion = (cot) => {
    const { _es_cotizacion, folio_cotizacion, fecha_cotizacion, ...limpia } = cot;
    void _es_cotizacion;
    void folio_cotizacion;
    void fecha_cotizacion;
    if (typeof abrirPedido === 'function') {
      abrirPedido({ ...limpia, _nueva_venta: true, estado: 'En laboratorio' });
    }
  };

  const eliminarCotizacion = (id) => {
    const restantes = cotizaciones.filter((c) => c.id !== id);
    setCotizaciones(restantes);
    try {
      window.localStorage.setItem(CLAVE_COTIZACIONES_LOCAL, JSON.stringify(restantes));
    } catch {
      // Silencioso
    }
    mostrarAviso('Cotización descartada.', 'success');
  };

  const cambiarEstadoRapido = async (item, nuevoEstado, evento) => {
    const volverAlEstadoGuardado = () => {
      if (evento && evento.target) evento.target.value = safeString(item.estado) || 'Ninguno';
    };

    const problema = validarVentaParaCambiarEstado(item);
    if (problema) {
      volverAlEstadoGuardado();
      return mostrarAviso(problema, 'warning');
    }

    if (nuevoEstado === 'Entregado' && safeString(item.estado) !== 'Entregado') {
      const sigueAdelante = typeof confirmar === 'function'
        ? await confirmar(mensajeConfirmarEntrega(item))
        : true;
      if (!sigueAdelante) {
        volverAlEstadoGuardado();
        return;
      }
    }

    try {
      await cambiarEstadoVentaLocal({ saleId: item.pedido_id, estado: nuevoEstado });
      await refrescarDatos({ sync: false });
      void sincronizarAhora({ pull: false });
    } catch (err) {
      volverAlEstadoGuardado();
      mostrarAviso('Error actualizando estado: ' + err.message, 'error');
    }
  };

  const manejarCancelarOptimista = async (item) => {
    if (typeof cancelarPedido !== 'function') return;

    const idItem = item.id;
    const saleId = item.pedido_id || item.id;

    try {
      const res = await cancelarPedido(item);
      if (res === true) {
        setAnulandoIds(prev => new Set(prev).add(idItem).add(saleId));
        if (typeof refrescarDatos === 'function') {
          void refrescarDatos({ sync: false });
        }
      }
    } catch (err) {
      setAnulandoIds(prev => {
        const next = new Set(prev);
        next.delete(idItem);
        next.delete(saleId);
        return next;
      });
      mostrarAviso('No se pudo cancelar el pedido: ' + err.message, 'error');
    }
  };

  const ejecutarCobro = async (item) => {
    const monto = safeNum(abonosRapidos[item.id]);
    const problema = validarCobroSobreVenta({ item, monto });
    if (problema) return mostrarAviso(problema, 'warning');
    if (procesandoCobroId === item.id) return;

    const formaPago = formasPagoRapidas[item.id] || 'Efectivo';
    let urlComprobanteFinal = item.comprobante_url || '';
    setProcesandoCobroId(item.id);

    try {
      const archivoFoto = comprobantesRapidos[item.id];
      if (formaPago === 'Transferencia' && archivoFoto) {
        setSubiendoId(item.id);
        const archivoComprimido = await comprimirImagen(archivoFoto);
        const nombreArchivo = `comprobante_${Date.now()}_${archivoFoto.name.replace(/[^a-zA-Z0-9.]/g, '')}`;

        let subido = false;
        if (navigator.onLine) {
          try {
            const { data, error } = await supabase.storage.from('comprobantes_pagos').upload(nombreArchivo, archivoComprimido, { upsert: false });
            if (error) throw error;
            urlComprobanteFinal = data.path;
            subido = true;
          } catch (err) {
            console.warn('[cobros] No se pudo subir a storage ahora; guardando localmente:', err);
          }
        }

        if (!subido) {
          const adjunto = await guardarAdjuntoLocal({
            blob: archivoComprimido,
            nombre: nombreArchivo,
            mime: 'image/jpeg',
            bucket: 'comprobantes_pagos',
            refType: 'pago',
            refId: item.pedido_id || item.id
          });
          urlComprobanteFinal = adjunto.ruta;
        }
        setSubiendoId(null);
      }

      const firmaPago = `${monto.toFixed(2)}:${formaPago}`;
      const intentoAnterior = clavesPago[item.pedido_id];
      const idEm = intentoAnterior?.firma === firmaPago ? intentoAnterior.clave : generarId();
      setClavesPago(prev => ({
        ...prev,
        [item.pedido_id]: { clave: idEm, firma: firmaPago }
      }));

      await registrarPagoLocal({
        saleId: item.pedido_id,
        amount: monto,
        method: formaPago,
        reference: null,
        receiptPath: urlComprobanteFinal || null,
        idempotencyKey: idEm
      });

      setClavesPago(prev => {
        const siguiente = { ...prev };
        delete siguiente[item.pedido_id];
        return siguiente;
      });
      setAbonosRapidos(prev => ({ ...prev, [item.id]: '' }));
      setComprobantesRapidos(prev => ({ ...prev, [item.id]: null }));

      await refrescarDatos({ sync: false });
      void sincronizarAhora({ pull: false }).then(() => {
        void refrescarDatos({ sync: false });
      });

      mostrarAviso('Pago registrado con éxito.', 'success');
    } catch (e) {
      mostrarAviso('Error al registrar el cobro rápido: ' + e.message, 'error');
    } finally {
      setProcesandoCobroId(null);
      setSubiendoId(null);
    }
  };

  const conteos = useMemo(() => {
    let pendientes = 0;
    let abiertas = 0;
    let laboratorio = 0;
    let listos = 0;
    let completados = 0;

    for (const item of pedidosFiltrados || []) {
      if (!item) continue;
      if (anulandoIds.has(item.id) || anulandoIds.has(item.pedido_id)) continue;

      const estado = safeString(item.estado);
      if (estado === 'Anulado') continue;

      const pVenta = safeNum(item.venta);
      const tieneVenta = Boolean(safeString(item.pedido_id).trim())
        || pVenta > 0
        || safeString(item.codigo_armazon).trim() !== ''
        || safeString(item.accesorio_id).trim() !== '';

      if (!tieneVenta) continue;

      const pFinal = calcularTotal(pVenta, item.descuento);
      const pAbono = safeNum(item.abono);
      const pSaldo = calcularSaldo(pVenta, item.descuento, pAbono);
      const estaPagado = pSaldo <= 0 && pFinal > 0;

      if (pSaldo > 0) pendientes += 1;
      if (estado !== 'Entregado') abiertas += 1;
      if (estado === 'En laboratorio') laboratorio += 1;
      if (estado === 'Listo para Entrega') listos += 1;
      if (estado === 'Entregado' && estaPagado) completados += 1;
    }

    return { pendientes, abiertas, laboratorio, listos, completados, cotizaciones: cotizaciones.length };
  }, [pedidosFiltrados, anulandoIds, cotizaciones.length]);

  const pedidosParaMostrar = useMemo(() => (pedidosFiltrados || []).filter(item => {
    if (!item) return false;
    if (anulandoIds.has(item.id) || anulandoIds.has(item.pedido_id)) return false;

    const pVenta = safeNum(item.venta);
    const pFinal = calcularTotal(pVenta, item.descuento);
    const pAbono = safeNum(item.abono);
    const pSaldo = calcularSaldo(pVenta, item.descuento, pAbono);

    const estado = safeString(item.estado);
    if (estado === 'Anulado') return false;

    const tieneVenta = Boolean(safeString(item.pedido_id).trim())
      || pVenta > 0
      || safeString(item.codigo_armazon).trim() !== ''
      || safeString(item.accesorio_id).trim() !== '';
    const tienePedido = tieneVenta && estado !== 'Anulado';
    const estaPagado = pSaldo <= 0 && pFinal > 0;

    if (!tienePedido) return false;

    const fPedido = safeString(item.fecha_venta || item.fecha).slice(0, 10);

    if (rangoFecha === 'hoy' && fPedido !== hoyISO()) return false;

    if (rangoFecha === 'historico') {
      if (periodoHistorico === 'ayer' && fPedido !== fechaOffsetISO(-1)) return false;
      if (periodoHistorico === '7dias' && fPedido < fechaOffsetISO(-7)) return false;
      if (periodoHistorico === 'este_mes' && fPedido.slice(0, 7) !== hoyISO().slice(0, 7)) return false;
      if (periodoHistorico === 'mes_pasado') {
        const d = new Date();
        d.setMonth(d.getMonth() - 1);
        if (fPedido.slice(0, 7) !== d.toISOString().slice(0, 7)) return false;
      }
      if (fechaDesde && fPedido < fechaDesde) return false;
      if (fechaHasta && fPedido > fechaHasta) return false;
    }

    if (filtroVendedor !== 'todos') {
      const vend = safeString(item.vendedor || item.atendido_por || item.usuario_nombre).trim();
      if (vend !== filtroVendedor) return false;
    }

    if (filtroFormaPago !== 'todas') {
      const fp = safeString(item.forma_pago).toLowerCase();
      if (!fp.includes(filtroFormaPago)) return false;
    }

    if (safeString(busqueda).trim().length >= 2) return true;

    if (filtroTab === 'Todas') return true;
    if (filtroTab === 'Activos') return pSaldo > 0;
    if (filtroTab === 'Abiertas') return estado !== 'Entregado';
    if (filtroTab === 'Laboratorio') return estado === 'En laboratorio';
    if (filtroTab === 'Listos') return estado === 'Listo para Entrega';
    if (filtroTab === 'Completados') return estaPagado;

    return true;
  }), [pedidosFiltrados, anulandoIds, filtroTab, busqueda, rangoFecha, periodoHistorico, fechaDesde, fechaHasta, filtroVendedor, filtroFormaPago]);

  const soloLocales = useMemo(() => contarSoloLocales(pedidosFiltrados).total, [pedidosFiltrados]);

  const exportarPedidosCSV = () => {
    const encabezados = ['Fecha', 'Paciente', 'Cedula', 'Estado', 'Armazon', 'Tipo Lente', 'Total', 'Abono', 'Saldo'];
    const escaparCelda = (val) => {
      const seguro = neutralizarFormula(safeString(val)).replace(/"/g, '""');
      return `"${seguro}"`;
    };
    const filas = pedidosParaMostrar.map(item => {
      const pVenta = safeNum(item.venta);
      const pFinal = calcularTotal(pVenta, item.descuento);
      const pAbono = safeNum(item.abono);
      const pSaldo = Math.max(0, calcularSaldo(pVenta, item.descuento, pAbono));
      return [
        safeString(item.fecha_venta || item.fecha).slice(0, 10),
        item.nombre,
        item.cedula,
        item.estado || 'Ninguno',
        item.codigo_armazon || '',
        item.tipo_lente || '',
        pFinal.toFixed(2),
        pAbono.toFixed(2),
        pSaldo.toFixed(2)
      ].map(escaparCelda).join(',');
    });
    const csv = '\uFEFF' + [encabezados.join(','), ...filas].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = `pedidos-vermas-${hoyISO()}.csv`;
    enlace.click();
    URL.revokeObjectURL(url);
    mostrarAviso(`Exportados ${pedidosParaMostrar.length} pedido(s) a CSV.`, 'success');
  };

  return (
    <div className="bg-white rounded-2xl shadow-sm p-4 sm:p-6 border border-slate-200">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 sm:gap-4 mb-5">
        <div>
          <h2 className="text-xl sm:text-2xl font-black text-slate-900"><IconoPedidos className="w-5 h-5 text-teal-700 inline-block mr-1.5 -mt-0.5" />Historial de Ventas</h2>
          <p className="text-xs sm:text-sm text-slate-500 font-medium">Control de órdenes de laboratorio, progreso de entrega, movimientos y pagos.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <button type="button" onClick={crearVentaDirecta} className="flex-1 sm:flex-initial bg-slate-900 hover:bg-slate-800 text-white px-4 sm:px-5 py-2.5 rounded-xl font-bold shadow-sm transition-all active:scale-95 text-xs sm:text-sm">
            <IconoMas className="w-4 h-4 inline-block mr-1.5 -mt-0.5" />Vender
          </button>
          <button
            type="button"
            onClick={() => setModalMovimiento(true)}
            className="flex-1 sm:flex-initial bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 px-4 py-2.5 rounded-xl font-bold shadow-xs transition-all text-xs sm:text-sm"
          >
            ⇄ Movimiento
          </button>
          {typeof onIrACaja === 'function' && (
            <button
              type="button"
              onClick={onIrACaja}
              className="flex-1 sm:flex-initial bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 px-4 py-2.5 rounded-xl font-bold shadow-xs transition-all text-xs sm:text-sm"
            >
              Cerrar caja
            </button>
          )}
          <button
            type="button"
            onClick={exportarPedidosCSV}
            disabled={pedidosParaMostrar.length === 0}
            className="flex-1 sm:flex-initial bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 px-3.5 py-2.5 rounded-xl font-bold shadow-xs transition-all text-xs sm:text-sm disabled:opacity-50"
          >
            <IconoDescargar className="w-4 h-4 inline-block mr-1 -mt-0.5" />CSV
          </button>
          <button
            type="button"
            onClick={() => setModalAyuda(true)}
            aria-label="Ayuda sobre historial de ventas"
            className="w-9 h-9 rounded-full border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-black text-xs flex items-center justify-center shrink-0"
          >
            ?
          </button>
        </div>
      </div>

      <div className="inline-flex bg-slate-100 p-1 rounded-xl border border-slate-200 mb-4">
        <button
          type="button"
          onClick={() => setSeccionPrincipal('ventas')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition ${
            seccionPrincipal === 'ventas' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Ventas
        </button>
        <button
          type="button"
          onClick={() => setSeccionPrincipal('movimientos')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition ${
            seccionPrincipal === 'movimientos' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Movimientos de caja ({movimientosCaja.length})
        </button>
      </div>

      {seccionPrincipal === 'movimientos' ? (
        <div className="border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex justify-between items-center">
            <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500">Tipo / Concepto / Monto / Hora</span>
            <button
              type="button"
              onClick={() => setModalMovimiento(true)}
              className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold"
            >
              + Registrar movimiento
            </button>
          </div>
          {movimientosCaja.length > 0 ? (
            <div className="divide-y divide-slate-100">
              {movimientosCaja.map((mov) => (
                <div key={mov.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
                  <div>
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200 mr-2">
                      {mov.tipo}
                    </span>
                    <span className="font-bold text-slate-900">{mov.concepto}</span>
                    <span className="text-xs text-slate-400 ml-2">{mov.fecha}</span>
                  </div>
                  <div className="flex items-center gap-4 shrink-0">
                    <span className="font-black text-slate-900 tabular-nums">${safeNum(mov.monto).toFixed(2)}</span>
                    <span className="text-xs text-slate-500 tabular-nums">{mov.hora}</span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-8 text-center text-sm text-slate-500">
              No hay movimientos de caja registrados aún.
            </div>
          )}
        </div>
      ) : (
        <>
          {soloLocales > 0 && (
            <div role="status" className="flex items-start gap-2 mb-4 p-3 rounded-lg bg-amber-50 border border-amber-300 text-amber-900 text-xs sm:text-sm">
              <span aria-hidden="true">⏳</span>
              <p className="font-semibold">
                {soloLocales === 1
                  ? '1 venta de esta lista está solo en este equipo.'
                  : `${soloLocales} ventas de esta lista están solo en este equipo.`}
                {' '}Aún no están en la nube; se subirán {cuandoSube(sinSesion)}. Si el equipo se apaga o se daña, se pierden.
              </p>
            </div>
          )}

          <div className="flex flex-col lg:flex-row gap-2.5 mb-3">
            <div className="inline-flex bg-slate-100 p-1 rounded-xl border border-slate-200 self-start shrink-0">
              <button
                type="button"
                onClick={() => setRangoFecha('hoy')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${rangoFecha === 'hoy' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'}`}
              >
                Hoy
              </button>
              <button
                type="button"
                onClick={() => setRangoFecha('historico')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${rangoFecha === 'historico' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'}`}
              >
                Histórico
              </button>
            </div>

            <input
              type="text"
              aria-label="Buscar paciente para generar pedido por cédula o nombre"
              placeholder="🔍 Busca por folio, paciente, examen o teléfono..."
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              className="flex-1 px-3.5 py-2 border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-teal-500 font-medium text-sm text-slate-900 bg-slate-50 focus:bg-white"
            />

            {rangoFecha === 'historico' && (
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Periodo del histórico"
                  value={periodoHistorico}
                  onChange={(e) => setPeriodoHistorico(e.target.value)}
                  className="px-3 py-2 border border-slate-300 rounded-xl bg-white text-xs font-bold text-slate-700"
                >
                  <option value="todo">TODO EL HISTÓRICO</option>
                  <option value="ayer">AYER</option>
                  <option value="7dias">ÚLTIMOS 7 DÍAS</option>
                  <option value="este_mes">ESTE MES</option>
                  <option value="mes_pasado">MES PASADO</option>
                </select>
                <input
                  type="date"
                  aria-label="Fecha desde"
                  value={fechaDesde}
                  onChange={(e) => setFechaDesde(e.target.value)}
                  className="px-2.5 py-1.5 border border-slate-300 rounded-xl bg-white text-xs text-slate-800"
                />
                <input
                  type="date"
                  aria-label="Fecha hasta"
                  value={fechaHasta}
                  onChange={(e) => setFechaHasta(e.target.value)}
                  className="px-2.5 py-1.5 border border-slate-300 rounded-xl bg-white text-xs text-slate-800"
                />
              </div>
            )}
          </div>

          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-6 pb-3 border-b border-slate-200">
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filtrar por vendedor"
                value={filtroVendedor}
                onChange={(e) => setFiltroVendedor(e.target.value)}
                className="px-3 py-1.5 border border-slate-300 rounded-xl bg-white text-xs font-bold text-slate-700"
              >
                <option value="todos">Todos los vendedores</option>
                {vendedoresDisponibles.map((v) => (
                  <option key={v} value={v}>{v}</option>
                ))}
              </select>

              <select
                aria-label="Filtrar por forma de pago"
                value={filtroFormaPago}
                onChange={(e) => setFiltroFormaPago(e.target.value)}
                className="px-3 py-1.5 border border-slate-300 rounded-xl bg-white text-xs font-bold text-slate-700"
              >
                <option value="todas">Cualquier forma de pago</option>
                <option value="efectivo">Efectivo</option>
                <option value="tarjeta">Tarjeta</option>
                <option value="transferencia">Transferencia</option>
                <option value="convenio">Convenio</option>
              </select>
            </div>

            {!safeString(busqueda).trim().length && (
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setFiltroTab('Todas')}
                  className={`px-3 py-1.5 text-xs font-bold rounded-xl transition-colors whitespace-nowrap ${filtroTab === 'Todas' ? 'bg-slate-900 text-white shadow-xs' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}
                >
                  Todos
                </button>
                <button
                  type="button"
                  onClick={() => setFiltroTab('Activos')}
                  className={`px-3 py-1.5 text-xs font-bold rounded-xl transition-colors whitespace-nowrap flex items-center gap-1.5 ${filtroTab === 'Activos' ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}
                >
                  <span>Por cobrar</span>
                  <span className="px-1.5 py-0.5 rounded-full text-[11px] font-black bg-white/20">
                    {formatearContador(conteos.pendientes)}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setFiltroTab('Abiertas')}
                  className={`px-3 py-1.5 text-xs font-bold rounded-xl transition-colors whitespace-nowrap flex items-center gap-1.5 ${filtroTab === 'Abiertas' ? 'bg-amber-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}
                >
                  <span>Abiertas</span>
                  <span className="px-1.5 py-0.5 rounded-full text-[11px] font-black bg-white/20">
                    {formatearContador(conteos.abiertas)}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setFiltroTab('Completados')}
                  className={`px-3 py-1.5 text-xs font-bold rounded-xl transition-colors whitespace-nowrap flex items-center gap-1.5 ${filtroTab === 'Completados' ? 'bg-emerald-700 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}
                >
                  <span>Pagadas</span>
                  <span className="px-1.5 py-0.5 rounded-full text-[11px] font-black bg-white/20">
                    {formatearContador(conteos.completados)}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setFiltroTab('Cotizaciones')}
                  className={`px-3 py-1.5 text-xs font-bold rounded-xl transition-colors whitespace-nowrap flex items-center gap-1.5 ${filtroTab === 'Cotizaciones' ? 'bg-amber-700 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}
                >
                  <span>Cotizaciones</span>
                  <span className="px-1.5 py-0.5 rounded-full text-[11px] font-black bg-white/20">
                    {formatearContador(conteos.cotizaciones)}
                  </span>
                </button>
              </div>
            )}
          </div>

          {filtroTab === 'Cotizaciones' ? (
            <div className="space-y-3">
              {cotizaciones.length === 0 ? (
                <div className="text-center bg-slate-50 p-8 rounded-xl border border-dashed border-slate-300 text-sm text-slate-500 font-medium">
                  No hay cotizaciones guardadas. Puedes guardar una desde la pantalla de Venta activando el interruptor «Cotización».
                </div>
              ) : (
                cotizaciones.map((cot) => {
                  const totalCot = calcularTotal(safeNum(cot.venta), cot.descuento);
                  return (
                    <div key={cot.id} className="border border-amber-200 bg-amber-50/30 rounded-xl p-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="px-2.5 py-0.5 rounded-lg bg-amber-600 text-white text-xs font-black">{cot.folio_cotizacion}</span>
                          <span className="font-black text-slate-900 text-sm">{safeString(cot.nombre) || 'Paciente'}</span>
                          <span className="text-xs text-slate-500">{cot.fecha_cotizacion}</span>
                        </div>
                        <p className="text-xs text-slate-600 mt-1">
                          Total cotizado: <strong>${totalCot.toFixed(2)}</strong>
                          {cot.codigo_armazon ? ` • Armazón: ${cot.codigo_armazon}` : ''}
                          {cot.tipo_lente ? ` • ${cot.tipo_lente}` : ''}
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => retomarCotizacion(cot)}
                          className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold"
                        >
                          Retomar como venta
                        </button>
                        <button
                          type="button"
                          onClick={() => eliminarCotizacion(cot.id)}
                          className="px-3 py-2 rounded-xl border border-red-200 bg-white text-red-700 text-xs font-bold"
                        >
                          Descartar
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {pedidosParaMostrar.map(item => {
                try {
                  const pVenta = safeNum(item.venta);
                  const pFinal = calcularTotal(pVenta, item.descuento);
                  const pAbono = safeNum(item.abono);
                  const pSaldo = calcularSaldo(pVenta, item.descuento, pAbono);

                  const estaPagado = pSaldo <= 0 && pFinal > 0;
                  const metodoActual = formasPagoRapidas[item.id] || 'Efectivo';
                  const estaProcesando = procesandoCobroId === item.id;

                  return (
                    <div key={item.id} className={`border p-4 sm:p-5 rounded-xl flex flex-col gap-4 shadow-sm hover:shadow-md transition-all ${estaPagado ? 'bg-green-50/30 border-green-200' : 'bg-indigo-50/15 border-indigo-100'}`}>
                      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3">
                        <div>
                          <h3 className="font-extrabold text-lg text-indigo-950">{safeString(item.nombre)}</h3>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs sm:text-sm text-gray-700 font-semibold mb-1">
                            {safeString(item.pedido_id) && <span>Pedido: {safeString(item.fecha_venta || item.fecha).slice(0, 10)}</span>}
                            <span>Registro: {safeString(item.fecha)}</span>
                            <span>🆔 {safeString(item.cedula)}</span>
                          </div>
                          <div className="flex gap-2 items-center flex-wrap mt-1">
                            <select
                              aria-label="Estado del pedido"
                              value={safeString(item.estado) || 'Ninguno'}
                              onChange={(e) => cambiarEstadoRapido(item, e.target.value, e)}
                              disabled={estaProcesando}
                              className={`px-3 py-1 min-h-9 rounded-full text-xs font-bold uppercase cursor-pointer outline-none focus:ring-2 focus:ring-teal-500 border shadow-sm transition-colors disabled:opacity-60 ${
                                item.estado === 'Entregado' ? 'bg-green-100 text-green-900 border-green-300' :
                                item.estado === 'Listo para Entrega' ? 'bg-blue-100 text-blue-900 border-blue-300' :
                                item.estado === 'En laboratorio' ? 'bg-yellow-100 text-yellow-900 border-yellow-300' :
                                'bg-gray-100 text-gray-800 border-gray-300'
                              }`}
                            >
                              <option value="Ninguno">Ninguno</option>
                              <option value="En laboratorio">🟡 En Laboratorio</option>
                              <option value="Listo para Entrega">🔵 Listo para Entrega</option>
                              <option value="Entregado">🟢 Entregado</option>
                            </select>

                            {item.comprobante_url && (
                              <BotonComprobante
                                ruta={item.comprobante_url}
                                refId={item.pedido_id || item.id}
                                className="text-xs bg-indigo-50 text-indigo-700 font-bold px-3 py-1 min-h-9 rounded-full border border-indigo-200 hover:bg-indigo-100 flex items-center gap-1 shadow-sm"
                              />
                            )}
                          </div>
                        </div>

                        <div className="flex gap-1.5 sm:gap-2 flex-wrap justify-start sm:justify-end w-full md:w-auto">
                          {esAdmin && (
                            <button type="button" onClick={() => manejarCancelarOptimista(item)} disabled={estaProcesando} className="bg-white border border-red-200 text-red-700 px-3 py-1.5 min-h-10 rounded-lg text-xs sm:text-sm font-bold shadow-sm hover:bg-red-50 transition-colors disabled:opacity-50 active:scale-95">
                              🗑️ Cancelar
                            </button>
                          )}
                          <button type="button" onClick={() => imprimirRecibo(item)} className="bg-white border border-gray-300 text-gray-800 px-3 py-1.5 min-h-10 rounded-lg text-xs sm:text-sm font-bold shadow-sm hover:bg-gray-50 transition-colors">
                            🧾 Recibo
                          </button>
                          <button type="button" onClick={() => imprimirOrdenTrabajo(item)} className="bg-white border border-gray-300 text-gray-800 px-3 py-1.5 min-h-10 rounded-lg text-xs sm:text-sm font-bold shadow-sm hover:bg-gray-50 transition-colors">
                            🖨️ Orden Lab
                          </button>
                          <button type="button" onClick={() => abrirPedido(item)} disabled={estaProcesando} className="bg-indigo-600 text-white px-4 sm:px-5 py-1.5 min-h-10 rounded-lg text-xs sm:text-sm font-bold shadow hover:bg-indigo-700 transition-colors disabled:opacity-50">
                            ✏️ Ver / Editar
                          </button>
                        </div>
                      </div>

                      {(() => {
                        const est = safeString(item.estado).trim();
                        const paso = est === 'Entregado' ? 3 : est === 'Listo para Entrega' ? 2 : est === 'En laboratorio' ? 1 : 0;
                        const pasos = [
                          { n: 1, label: 'En laboratorio' },
                          { n: 2, label: 'Listo para entrega' },
                          { n: 3, label: 'Entregado' }
                        ];
                        return (
                          <div className="bg-white/80 rounded-xl border border-slate-200 px-3 py-2.5 space-y-2">
                            <div className="grid grid-cols-3 gap-2">
                              {pasos.map(p => (
                                <div key={p.n} className="space-y-1">
                                  <div className={`h-1.5 rounded-full transition-all ${paso >= p.n ? (paso === 3 ? 'bg-emerald-600' : paso === 2 ? 'bg-blue-600' : 'bg-amber-500') : 'bg-slate-200'}`} />
                                  <p className={`text-[10px] sm:text-[11px] font-bold ${paso >= p.n ? 'text-slate-800' : 'text-slate-400'}`}>
                                    {paso >= p.n ? '✓ ' : ''}{p.label}
                                  </p>
                                </div>
                              ))}
                            </div>
                            {(safeString(item.codigo_armazon) || safeString(item.tipo_lente) || safeString(item.combo_nombre)) && (
                              <div className="flex flex-wrap gap-2 pt-1 border-t border-slate-100 text-[11px] text-slate-600 font-semibold">
                                {safeString(item.combo_nombre) && <span className="px-2 py-0.5 rounded-md bg-teal-50 text-teal-800 border border-teal-200">🎁 {safeString(item.combo_nombre)}</span>}
                                {safeString(item.codigo_armazon) && <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-800">👓 Armazón: {safeString(item.codigo_armazon)}</span>}
                                {safeString(item.tipo_lente) && <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-800">🔬 {safeString(item.tipo_lente)} {safeString(item.material_lente)}</span>}
                              </div>
                            )}
                          </div>
                        );
                      })()}

                      <div className="bg-white p-3 sm:p-4 rounded-xl border border-gray-200 flex flex-col xl:flex-row justify-between items-stretch xl:items-center gap-4">
                        <div className="flex flex-wrap sm:flex-nowrap gap-4 sm:gap-6 justify-between sm:justify-start">
                          <div>
                            <p className="text-[11px] text-gray-700 font-bold uppercase mb-0.5">Costo Total</p>
                            <p className="text-base sm:text-lg font-black tabular-nums text-gray-900">${pFinal.toFixed(2)}</p>
                          </div>
                          <div>
                            <p className="text-[11px] text-gray-700 font-bold uppercase mb-0.5">Abonado</p>
                            <p className="text-base sm:text-lg font-black tabular-nums text-green-700">${pAbono.toFixed(2)}</p>
                          </div>
                          <div className="sm:pl-6 sm:border-l border-gray-200">
                            <p className="text-[11px] text-gray-700 font-bold uppercase mb-0.5">Saldo Pendiente</p>
                            <p className={`text-lg sm:text-xl font-black tabular-nums ${pSaldo > 0 ? 'text-red-600' : 'text-gray-500'}`}>${Math.max(0, pSaldo).toFixed(2)}</p>
                          </div>
                        </div>

                        <div className="w-full xl:w-auto flex justify-end">
                          {estaPagado ? (
                            <div className="w-full sm:w-auto justify-center bg-green-100 text-green-900 px-6 py-2 rounded-lg font-black text-xs sm:text-sm uppercase flex items-center gap-2 border border-green-200 shadow-sm">
                              ✅ Pago Completado
                            </div>
                          ) : (
                            <div className="flex flex-wrap items-center gap-2 bg-gray-50 p-2 sm:p-2.5 rounded-lg border border-gray-200 w-full sm:w-auto justify-end">
                              <span className="text-xs font-bold text-gray-700">ABONAR:</span>
                              <button
                                type="button"
                                onClick={() => manejarCambioAbono(item.id, pSaldo.toFixed(2))}
                                className="px-2 py-1 rounded bg-white border border-slate-300 text-[11px] font-bold text-slate-700 hover:bg-slate-100"
                              >
                                Total
                              </button>
                              <span className="text-gray-800 font-bold">$</span>
                              <input
                                type="number"
                                step="0.01"
                                aria-label="Monto de abono rápido"
                                placeholder="Monto"
                                disabled={estaProcesando}
                                value={abonosRapidos[item.id] || ''}
                                onChange={(e) => manejarCambioAbono(item.id, e.target.value)}
                                className="w-20 p-1.5 min-h-9 border border-gray-300 rounded outline-none focus:ring-2 focus:ring-teal-500 text-sm text-center font-bold bg-white text-gray-900 disabled:opacity-60"
                              />
                              <select
                                aria-label="Forma de pago"
                                value={metodoActual}
                                disabled={estaProcesando}
                                onChange={(e) => manejarCambioFormaPago(item.id, e.target.value)}
                                className="p-1.5 min-h-9 border border-gray-300 rounded outline-none focus:ring-2 focus:ring-teal-500 text-xs bg-white font-semibold cursor-pointer text-gray-900 disabled:opacity-60"
                              >
                                <option value="Efectivo">Efectivo</option>
                                <option value="Transferencia">Transferencia</option>
                                <option value="Tarjeta Débito">Tarjeta Débito</option>
                                <option value="Tarjeta Crédito">Tarjeta Crédito</option>
                                <option value="Convenio">Convenio</option>
                              </select>

                              {metodoActual === 'Transferencia' && (
                                <input
                                  type="file"
                                  accept="image/*"
                                  aria-label="Adjuntar foto de comprobante de transferencia"
                                  disabled={estaProcesando}
                                  onChange={(e) => manejarCambioArchivo(item.id, e.target.files[0])}
                                  className="text-[10px] text-gray-700 w-44 cursor-pointer file:py-1 file:px-2 file:rounded-lg file:border-0 file:text-[10px] file:font-bold file:bg-indigo-600 file:text-white hover:file:bg-indigo-700 disabled:opacity-60"
                                  title="Adjuntar comprobante"
                                />
                              )}

                              <button
                                type="button"
                                onClick={() => ejecutarCobro(item)}
                                disabled={estaProcesando}
                                className="bg-green-700 text-white px-4 py-1.5 min-h-10 rounded-lg font-bold text-xs sm:text-sm hover:bg-green-800 disabled:bg-gray-400 disabled:cursor-not-allowed shadow-sm transition-colors whitespace-nowrap active:scale-95"
                              >
                                {estaProcesando
                                  ? (subiendoId === item.id ? 'Subiendo...' : 'Procesando...')
                                  : 'Cobrar'}
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                } catch {
                  return <div key={`error-${item.id}`} className="bg-red-50 p-4 rounded-xl text-red-700 font-bold border border-red-200">Error visual en pedido.</div>;
                }
              })}

              {pedidosParaMostrar.length === 0 && (
                <div className="text-center bg-slate-50 p-8 sm:p-12 rounded-xl border border-dashed border-slate-300 space-y-3">
                  <p className="text-slate-800 font-bold text-base sm:text-lg">
                    {hayFiltrosActivos ? 'Ninguna venta coincide' : 'No hay pedidos en esta sección.'}
                  </p>
                  <p className="text-slate-500 text-xs sm:text-sm font-medium">
                    {hayFiltrosActivos
                      ? 'Prueba con otro estado, vendedor, forma de pago o fechas.'
                      : 'Cambia de pestaña o utiliza el buscador superior.'}
                  </p>
                  {hayFiltrosActivos && (
                    <button
                      type="button"
                      onClick={quitarFiltros}
                      className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold"
                    >
                      Quitar filtros
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {modalMovimiento && (
        <div
          className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center z-50 p-4"
          onClick={(e) => e.target === e.currentTarget && setModalMovimiento(false)}
        >
          <form
            onSubmit={registrarMovimientoCaja}
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md p-6 space-y-4"
          >
            <div className="flex justify-between items-center">
              <h3 className="font-black text-slate-900 text-lg">Registrar movimiento</h3>
              <button
                type="button"
                onClick={() => setModalMovimiento(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 text-sm font-bold"
              >
                ✕
              </button>
            </div>

            <div>
              <label htmlFor="tipo-mov-caja" className="block text-xs font-bold text-slate-700 mb-1">
                Tipo de movimiento
              </label>
              <select
                id="tipo-mov-caja"
                value={tipoMovimiento}
                onChange={(e) => setTipoMovimiento(e.target.value)}
                className="w-full p-2.5 border border-slate-300 rounded-xl bg-white text-sm font-semibold text-slate-900"
              >
                <option value="Retiro de efectivo">Retiro de efectivo</option>
                <option value="Entrada de efectivo">Entrada de efectivo</option>
                <option value="Pago de servicio">Pago de servicio</option>
              </select>
            </div>

            <div>
              <label htmlFor="concepto-mov-caja" className="block text-xs font-bold text-slate-700 mb-1">
                Concepto
              </label>
              <input
                id="concepto-mov-caja"
                type="text"
                value={conceptoMovimiento}
                onChange={(e) => setConceptoMovimiento(e.target.value)}
                placeholder="Pago a proveedor, retiro parcial..."
                className="w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 text-sm text-slate-900"
              />
            </div>

            <div>
              <label htmlFor="monto-mov-caja" className="block text-xs font-bold text-slate-700 mb-1">
                Monto ($)
              </label>
              <input
                id="monto-mov-caja"
                type="number"
                step="0.01"
                value={montoMovimiento}
                onChange={(e) => setMontoMovimiento(e.target.value)}
                placeholder="0.00"
                className="w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 text-sm font-bold text-slate-900"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setModalMovimiento(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold"
              >
                Registrar
              </button>
            </div>
          </form>
        </div>
      )}

      {modalAyuda && (
        <div
          className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center z-50 p-4"
          onClick={(e) => e.target === e.currentTarget && setModalAyuda(false)}
        >
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md p-6 space-y-4">
            <h3 className="font-black text-slate-900 text-lg">Cómo atender una venta ya hecha</h3>
            <p className="text-xs text-slate-500">Buscar, abonar, reimprimir o cancelar.</p>
            <ol className="space-y-2.5 text-xs text-slate-700 list-decimal pl-4">
              <li><strong>Busca por folio, nombre, examen o teléfono</strong> (o en los últimos dígitos). Las tarjetas de arriba son ventas del turno, sin importar la búsqueda.</li>
              <li><strong>Abre su detalle</strong>: ahí ves lo cobrado, la orden de laboratorio y si tiene factura. Desde ahí reimprimes o mandas el ticket.</li>
              <li><strong>Registra un abono</strong>: si tiene saldo, usa «Registrar abono» con el monto y la forma de pago. La venta se entrega hasta que quede en $0.</li>
              <li><strong>Garantía o cancelación</strong>: si una venta salió mal o no se va a hacer, se cancela con su motivo.</li>
              <li><strong>Reimprime o consulta</strong>: depende del corte de caja del pago: con el corte abierto, en efectivo; ya cerrado, por transferencia. Si no tienes permiso, se pide autorización en Solicitudes.</li>
            </ol>
            <div className="flex justify-end pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setModalAyuda(false)}
                className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold"
              >
                Entendido
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}