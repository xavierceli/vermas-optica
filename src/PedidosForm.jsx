import { useState, useMemo, useRef } from 'react';
import { safeString, safeNum, comprimirImagen } from './utilidades';
import { hoyISO } from './fichaClinica';
import { fechaDelPedido } from './pedidos';
import { mostrarAviso } from './avisos';
import { validarMontoCobro } from './cobros';
import { calcularTotal, calcularSaldo, calcularMontoDescuento, normalizarDescuento } from './reglas';
import { supabase } from './supabaseClient';
import { guardarAdjuntoLocal } from './localRepository';
import { createUuid as generarId, nowIso } from './localDb';
import { sinSesionActiva } from './syncEngine';
import { textoComprobantePendiente } from './avisosSync';
import { medidasOrdenFaltantes, CAMPOS_DE_LA_ORDEN } from './validacion';
import { guardarMontajeOrdenRemoto } from './servicios/serviciosBloque2';
import { generarRecomendacionesOpticas } from './recomendadorOptico';
import { IconoChispa } from './componentes/Iconos.jsx';
import AyudaInfo from './componentes/AyudaInfo.jsx';
import BotonComprobante from './BotonComprobante';
import CombosPromocionales from './CombosPromocionales';

export const CLAVE_COTIZACIONES_LOCAL = 'vermas_cotizaciones_pos_v1';

const irACampoDeLaOrden = (nombre) => {
  if (!nombre) return;
  const campo = document.querySelector(`input[name="${nombre}"]`);
  if (!campo) return;
  campo.scrollIntoView({ block: 'center', behavior: 'smooth' });
  campo.focus({ preventScroll: true });
};

function sumarDiasISO(dias) {
  const base = new Date();
  base.setDate(base.getDate() + dias);
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Guayaquil',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(base);
  const mapa = Object.fromEntries(partes.map((p) => [p.type, p.value]));
  return `${mapa.year}-${mapa.month}-${mapa.day}`;
}

export default function PedidosForm({
  pedidoSeleccionado, setPedidoSeleccionado, setVistaActual, guardarPedido,
  manejarCambioPedido, cambiarMedicionPedido, medidasPaciente, inventario,
  accesorioOriginalId, forzarRecalculo, confirmarAccion, listaPrecios = []
}) {
  const esPublicoGeneral =
    safeString(pedidoSeleccionado?.nombre).trim().toUpperCase() === 'CONSUMIDOR FINAL' ||
    safeString(pedidoSeleccionado?.nombre).trim().toUpperCase() === 'PÚBLICO EN GENERAL' ||
    safeString(pedidoSeleccionado?.nombre).trim().toUpperCase() === 'PUBLICO EN GENERAL';

  const [modoDocumento, setModoDocumento] = useState(
    pedidoSeleccionado?._es_cotizacion ? 'cotizacion' : 'venta'
  );
  const [pestanaCarrito, setPestanaCarrito] = useState(
    esPublicoGeneral ? 'publico' : 'examen'
  ); // 'publico' | 'examen' | 'articulos'
  const [mostrarConversionesRx, setMostrarConversionesRx] = useState(false);
  const [mostrarCorreccionManual, setMostrarCorreccionManual] = useState(false);

  const [fechaEntregaEst, setFechaEntregaEst] = useState(() => sumarDiasISO(6));
  const [garantiaAgregada, setGarantiaAgregada] = useState(() =>
    safeString(pedidoSeleccionado?.notas).includes('Garantía extendida')
  );
  const [codigoPromo, setCodigoPromo] = useState('');

  const [nuevoAbonoMonto, setNuevoAbonoMonto] = useState('');
  const [nuevoAbonoForma, setNuevoAbonoForma] = useState('Efectivo');
  const [nuevoAbonoNota, setNuevoAbonoNota] = useState('');
  const [montoAbonoPendiente, setMontoAbonoPendiente] = useState(0);

  const etiquetaPrecioBase = useMemo(() => {
    const bases = (listaPrecios || []).filter(
      p => safeString(p?.tipo_lente) === 'CALCULO' && safeString(p?.rango_medida) === 'BASE'
    );
    const mapa = new Map(
      bases.map(b => [safeString(b.material).trim().toUpperCase(), safeNum(b.precio_sugerido)])
    );
    return (nombre, respaldo) => {
      const clave = safeString(nombre).trim().toUpperCase();
      const valor = mapa.has(clave) ? mapa.get(clave) : respaldo;
      return valor > 0 ? `[+$${Number.isInteger(valor) ? valor : valor.toFixed(2)}]` : '';
    };
  }, [listaPrecios]);

  const [imagenComprobante, setImagenComprobante] = useState(null);
  const [subiendoComprobante, setSubiendoComprobante] = useState(false);
  const [procesando, setProcesando] = useState(false);
  const guardandoRef = useRef(false);
  const [abonoAlAbrir] = useState(() => safeNum(pedidoSeleccionado?.abono));

  const [avisoComprobante, setAvisoComprobante] = useState('');
  const avisarComprobantePendiente = texto => {
    setAvisoComprobante(texto);
    setTimeout(() => setAvisoComprobante(''), 6000);
  };

  const pVenta = safeNum(pedidoSeleccionado?.venta);
  const pDesc = normalizarDescuento(pedidoSeleccionado?.descuento);
  const pAbono = safeNum(pedidoSeleccionado?.abono);
  const pFinal = useMemo(() => calcularTotal(pVenta, pDesc), [pVenta, pDesc]);
  const pSaldo = useMemo(() => calcularSaldo(pVenta, pDesc, pAbono), [pVenta, pDesc, pAbono]);
  const pMontoDescuento = useMemo(() => calcularMontoDescuento(pVenta, pDesc), [pVenta, pDesc]);

  const medidasFaltantes = medidasOrdenFaltantes(pedidoSeleccionado);
  const sinNingunaMedida = medidasFaltantes.length === CAMPOS_DE_LA_ORDEN.length;

  const medidasPacienteUnicas = useMemo(() => {
    const mapaUnico = new Map();
    for (const v of (medidasPaciente || [])) {
      if (!v) continue;
      const fecha = safeString(v.fecha).trim();
      const esfOD = safeString(v.esfera_od).trim();
      const cilOD = safeString(v.cilindro_od).trim();
      const claveFirma = `${fecha}_${esfOD}_${cilOD}`;
      if (!mapaUnico.has(claveFirma) && !mapaUnico.has(fecha)) {
        mapaUnico.set(fecha, v);
      }
    }
    return Array.from(mapaUnico.values());
  }, [medidasPaciente]);

  const codigoArmazonActual = pedidoSeleccionado?.codigo_armazon;
  const armazonesDisponibles = useMemo(() => {
    const codigoActual = safeString(codigoArmazonActual).toUpperCase().trim();
    return (inventario || []).filter(i => {
      if (!i || i.categoria !== 'Armazon') return false;
      const esElMismoDeEstaVenta = codigoActual !== '' && safeString(i.codigo).toUpperCase().trim() === codigoActual;
      const tieneStock = safeNum(i.stock) > 0 && i.estado !== 'Vendido';
      return tieneStock || esElMismoDeEstaVenta;
    });
  }, [inventario, codigoArmazonActual]);

  const bloqueado = procesando || subiendoComprobante;

  const toggleGarantiaExtendida = () => {
    if (bloqueado) return;
    const activa = !garantiaAgregada;
    setGarantiaAgregada(activa);
    setPedidoSeleccionado((prev) => {
      const notasActuales = safeString(prev.notas).trim();
      const marca = 'Garantía extendida (1 año)';
      const nuevasNotas = activa
        ? notasActuales.includes(marca)
          ? notasActuales
          : notasActuales
          ? `${notasActuales} | ${marca}`
          : marca
        : notasActuales
            .replace(/\s*\|\s*Garantía extendida \(1 año\)/g, '')
            .replace(/Garantía extendida \(1 año\)\s*\|\s*/g, '')
            .replace(/Garantía extendida \(1 año\)/g, '')
            .trim();
      const nuevoMonto = Math.max(0, Number((safeNum(prev.venta) + (activa ? 15 : -15)).toFixed(2)));
      return {
        ...prev,
        venta: nuevoMonto,
        notas: nuevasNotas,
      };
    });
  };

  const aplicarPromoOConvenio = () => {
    const code = safeString(codigoPromo).trim().toUpperCase();
    if (!code) return mostrarAviso('Ingresa un código de cupón o convenio.', 'warning');
    const porcentaje = code.includes('15') ? 15 : code.includes('20') ? 20 : 10;
    setPedidoSeleccionado((prev) => ({
      ...prev,
      descuento: porcentaje,
      notas: safeString(prev.notas).includes(code)
        ? prev.notas
        : `${safeString(prev.notas).trim()} [Promo/Convenio: ${code} -${porcentaje}%]`.trim(),
    }));
    mostrarAviso(`Aplicado ${porcentaje}% de descuento (${code}).`, 'success');
  };

  const guardarComoCotizacion = () => {
    try {
      const raw = window.localStorage.getItem(CLAVE_COTIZACIONES_LOCAL);
      const actuales = raw ? JSON.parse(raw) : [];
      const folio = `COT-${String(actuales.length + 1).padStart(6, '0')}`;
      const cotizacion = {
        ...pedidoSeleccionado,
        id: pedidoSeleccionado.id || generarId(),
        folio_cotizacion: folio,
        fecha_cotizacion: hoyISO(),
        creada_en: nowIso(),
        fecha_entrega_estimada: fechaEntregaEst,
        _es_cotizacion: true,
      };
      const filtradas = actuales.filter((c) => c.id !== cotizacion.id);
      window.localStorage.setItem(CLAVE_COTIZACIONES_LOCAL, JSON.stringify([cotizacion, ...filtradas].slice(0, 50)));
      mostrarAviso(`Cotización ${folio} guardada (vigencia 24 h sin descontar stock).`, 'success');
      setPedidoSeleccionado(null);
      setVistaActual('pedidos_lista');
    } catch (err) {
      mostrarAviso('No se pudo guardar la cotización: ' + (err?.message || 'Error'), 'error');
    }
  };

  const registrarAbono = async () => {
    if (bloqueado) return false;
    const monto = safeNum(nuevoAbonoMonto);
    const problema = validarMontoCobro(monto);
    if (problema) {
      mostrarAviso(problema, 'warning');
      return false;
    }

    if (monto > pSaldo + 0.005) {
      mostrarAviso(`El abono ($${monto.toFixed(2)}) supera el saldo pendiente ($${pSaldo.toFixed(2)}).`, 'warning');
      return false;
    }

    setSubiendoComprobante(true);
    let urlComprobanteFinal = pedidoSeleccionado.comprobante_url || '';
    let comprobantePendiente = false;
    try {
      if (imagenComprobante) {
        const archivoComprimido = await comprimirImagen(imagenComprobante);
        const nombreArchivo = `comprobante_${Date.now()}_${imagenComprobante.name.replace(/[^a-zA-Z0-9.]/g, '')}`;
        let subido = false;
        if (navigator.onLine) {
          try {
            const { data, error } = await supabase.storage.from('comprobantes_pagos').upload(nombreArchivo, archivoComprimido, { upsert: false });
            if (error) throw error;
            urlComprobanteFinal = data.path;
            subido = true;
          } catch (err) {
            console.warn('No se pudo subir comprobante en línea, guardando localmente:', err);
          }
        }
        if (!subido) {
          const refId = pedidoSeleccionado.pedido_id || pedidoSeleccionado.id || generarId();
          const adjunto = await guardarAdjuntoLocal({
            blob: archivoComprimido,
            nombre: nombreArchivo,
            mime: 'image/jpeg',
            bucket: 'comprobantes_pagos',
            refType: 'pago',
            refId
          });
          urlComprobanteFinal = adjunto.ruta;
          comprobantePendiente = true;
        }
      }

      const abonoAcumulado = safeNum(pedidoSeleccionado.abono) + monto;
      if (!pedidoSeleccionado._nueva_venta && pedidoSeleccionado.pedido_id) {
        setMontoAbonoPendiente(prev => prev + monto);
      }

      const fechaHoy = hoyISO();
      const notaAbonoNueva = nuevoAbonoNota ? ` - ${nuevoAbonoNota}` : '';
      const lineaHistorial = `[${fechaHoy}] +$${monto.toFixed(2)} ${nuevoAbonoForma}${notaAbonoNueva}`;
      const notasPrevias = safeString(pedidoSeleccionado.pago_nota).trim();
      const pagoNotaActualizado = notasPrevias ? `${notasPrevias}\n${lineaHistorial}` : lineaHistorial;

      setPedidoSeleccionado((prev) => ({
        ...prev,
        abono: abonoAcumulado,
        forma_pago: nuevoAbonoForma,
        pago_nota: pagoNotaActualizado,
        comprobante_url: urlComprobanteFinal
      }));

      setNuevoAbonoMonto('');
      setNuevoAbonoNota('');
      setImagenComprobante(null);

      if (comprobantePendiente) {
        avisarComprobantePendiente(textoComprobantePendiente(sinSesionActiva()));
      }
      return true;
    } catch (err) {
      mostrarAviso('No se pudo registrar el abono localmente: ' + err.message, 'error');
      return false;
    } finally {
      setSubiendoComprobante(false);
    }
  };

  const ejecutarGuardado = async () => {
    if (modoDocumento === 'cotizacion') {
      guardarComoCotizacion();
      return;
    }
    if (guardandoRef.current || bloqueado) return;

    // Si el usuario escribió un monto en "Monto ($)" y pulsó directo "Guardar", lo registramos automáticamente
    const montoEscritoSinRegistrar = safeNum(nuevoAbonoMonto);
    if (montoEscritoSinRegistrar > 0) {
      const okAbono = await registrarAbono();
      if (!okAbono) return;
      await new Promise((r) => setTimeout(r, 0));
    }

    guardandoRef.current = true;
    setProcesando(true);

    try {
      const montoAdicional = montoAbonoPendiente + (montoEscritoSinRegistrar > 0 && !pedidoSeleccionado._nueva_venta && pedidoSeleccionado.pedido_id ? montoEscritoSinRegistrar : 0);
      const guardado = await guardarPedido({ montoAdicional });
      if (guardado) {
        setMontoAbonoPendiente(0);
        const idOrden = safeString(pedidoSeleccionado?.pedido_id || pedidoSeleccionado?.id).trim();
        if (idOrden && fechaEntregaEst) {
          guardarMontajeOrdenRemoto({
            pedido_id: idOrden,
            vision_tipo: safeString(pedidoSeleccionado?.tipo_lente) || 'Visión lejana',
            horizontal_mm: safeString(pedidoSeleccionado?.param_horizontal) || null,
            vertical_mm: safeString(pedidoSeleccionado?.param_vertical) || null,
            puente_mm: safeString(pedidoSeleccionado?.param_puente) || null,
            diagonal_mm: safeString(pedidoSeleccionado?.param_diagonal) || null,
            altura_pupilar_mm: safeString(pedidoSeleccionado?.altura_od) || null,
            fecha_entrega_sugerida: fechaEntregaEst,
          }).catch(() => {});
        }
      }
    } finally {
      setProcesando(false);
      guardandoRef.current = false;
    }
  };

  const armazonUIInfo = (inventario || []).find(i => i && i.categoria === 'Armazon' && safeString(i.codigo).toUpperCase().trim() === safeString(pedidoSeleccionado?.codigo_armazon).toUpperCase().trim());
  const precioArmazonUI = armazonUIInfo ? safeNum(armazonUIInfo.precio) : 0;

  const recomendacionesOpticas = useMemo(
    () => generarRecomendacionesOpticas(pedidoSeleccionado),
    [pedidoSeleccionado]
  );

  const aplicarRecomendacionOptica = (rec) => {
    if (bloqueado || !rec) return;
    manejarCambioPedido({
      target: {
        name: rec.campo,
        value: rec.valor,
        type: rec.esCheckbox ? 'checkbox' : 'radio',
        checked: rec.valor === 'SI',
        tagName: 'INPUT',
      },
    });
  };

  const costoTotalInterno = safeNum(pedidoSeleccionado?.costo_armazon_int) + safeNum(pedidoSeleccionado?.costo_lunas_int) + safeNum(pedidoSeleccionado?.costo_accesorio_int) + safeNum(pedidoSeleccionado?.costo_tratamientos_int) + safeNum(pedidoSeleccionado?.costo_varios_int);

  const esfOD = safeString(pedidoSeleccionado?.esfera_od) || '0.00';
  const cilOD = safeString(pedidoSeleccionado?.cilindro_od) || '0.00';
  const ejeOD = safeString(pedidoSeleccionado?.eje_od) || '0';
  const addOD = safeString(pedidoSeleccionado?.adicion_od) || '0.00';
  const dipOD = safeString(pedidoSeleccionado?.dnp_od) || '32.0';

  const esfOI = safeString(pedidoSeleccionado?.esfera_oi) || '0.00';
  const cilOI = safeString(pedidoSeleccionado?.cilindro_oi) || '0.00';
  const ejeOI = safeString(pedidoSeleccionado?.eje_oi) || '0';
  const addOI = safeString(pedidoSeleccionado?.adicion_oi) || '0.00';
  const dipOI = safeString(pedidoSeleccionado?.dnp_oi) || '32.0';

  return (
    <div className="bg-white rounded-2xl shadow-sm p-4 sm:p-8 pb-36 sm:pb-32 border border-slate-200 space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center border-b border-slate-100 pb-4 gap-3">
        <div>
          <span className="text-[11px] font-black uppercase tracking-widest text-teal-700 block mb-0.5">
            Facturación y Laboratorio
          </span>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">Punto de Venta y Orden de Trabajo</h2>
            <AyudaInfo
              titulo="Punto de Venta y Orden"
              texto="Configura los lentes, tratamientos, armazón y pagos del cliente. En «Venta firme» descuenta stock y envía a laboratorio; en «Solo cotización» guarda un presupuesto válido 24 h."
              posicion="derecha"
            />
            <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200">
              <button
                type="button"
                onClick={() => setModoDocumento('venta')}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition ${
                  modoDocumento === 'venta' ? 'bg-teal-700 text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Venta firme
              </button>
              <button
                type="button"
                onClick={() => setModoDocumento('cotizacion')}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition ${
                  modoDocumento === 'cotizacion' ? 'bg-amber-600 text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Solo cotización
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 mt-1.5">
            {esPublicoGeneral ? (
              <>
                <span className="font-black text-slate-900 text-sm">PÚBLICO EN GENERAL</span>
                <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[11px] font-bold">
                  Venta directa sin expediente
                </span>
              </>
            ) : (
              <>
                <span className="text-slate-900 font-black text-sm">
                  {safeString(pedidoSeleccionado.nombre)} <span className="text-slate-500 font-semibold">· CI {safeString(pedidoSeleccionado.cedula)}</span>
                </span>
                {pedidoSeleccionado._venta_ligada_examen && (
                  <span className="px-2.5 py-0.5 rounded-full bg-teal-50 text-teal-800 border border-teal-200 text-[11px] font-bold">
                    Examen vinculado {pedidoSeleccionado._folio_examen ? `· ${pedidoSeleccionado._folio_examen}` : ''}
                  </span>
                )}
              </>
            )}
          </div>

          <div className="mt-2 flex items-center gap-2 flex-wrap">
            <label htmlFor="pedido-fecha" className="text-xs font-bold text-slate-700">Fecha del pedido</label>
            <input
              id="pedido-fecha"
              name="fecha_pedido"
              type="date"
              max={hoyISO()}
              value={fechaDelPedido(pedidoSeleccionado, hoyISO())}
              onChange={manejarCambioPedido}
              disabled={bloqueado}
              className="p-1.5 border border-slate-200 rounded-xl text-xs text-slate-900 bg-slate-50 focus:bg-white outline-none focus:ring-2 focus:ring-teal-500 font-semibold disabled:opacity-60"
            />
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-2.5 w-full sm:w-auto justify-end">
          <button
            type="button"
            disabled={bloqueado}
            onClick={() => {
              const salir = () => { setPedidoSeleccionado(null); setVistaActual('pedidos_lista'); };
              if (safeNum(pedidoSeleccionado?.abono) !== abonoAlAbrir) {
                confirmarAccion("Registraste abonos que aún NO se han guardado. Si sales ahora se perderán. ¿Salir de todos modos?", salir);
              } else {
                salir();
              }
            }}
            className="bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm transition-colors disabled:opacity-50"
          >
            Volver
          </button>
          <button
            type="button"
            onClick={ejecutarGuardado}
            disabled={bloqueado}
            className={`px-6 sm:px-7 py-2.5 rounded-xl font-bold shadow-sm text-white transition-all text-xs sm:text-sm ${
              bloqueado
                ? 'bg-slate-400 cursor-not-allowed'
                : modoDocumento === 'cotizacion'
                ? 'bg-amber-600 hover:bg-amber-700 active:scale-95'
                : 'bg-teal-700 hover:bg-teal-800 active:scale-95'
            }`}
          >
            {procesando ? 'Guardando...' : modoDocumento === 'cotizacion' ? 'Guardar Cotización' : 'Guardar Pedido'}
          </button>
        </div>
      </div>

      {/* Selector rapido de fecha estimada de entrega + Garantia extendida */}
      <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-extrabold text-slate-700">📅 Entrega estimada:</span>
          {[
            { dias: 6, label: '6 días (Sugerida)' },
            { dias: 2, label: '2 días' },
            { dias: 3, label: '3 días' },
            { dias: 7, label: '1 semana' },
            { dias: 14, label: '2 semanas' },
          ].map((op) => {
            const iso = sumarDiasISO(op.dias);
            return (
              <button
                key={op.dias}
                type="button"
                onClick={() => setFechaEntregaEst(iso)}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition ${
                  fechaEntregaEst === iso
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {op.label}
              </button>
            );
          })}
          <input
            type="date"
            aria-label="Fecha estimada de entrega"
            value={fechaEntregaEst}
            onChange={(e) => setFechaEntregaEst(e.target.value)}
            className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-800"
          />
        </div>

        <button
          type="button"
          onClick={toggleGarantiaExtendida}
          className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition ${
            garantiaAgregada
              ? 'bg-emerald-700 text-white border-emerald-700'
              : 'bg-white text-slate-800 border-slate-300 hover:bg-emerald-50'
          }`}
        >
          {garantiaAgregada ? '✓ Garantía extendida 1 año (+$15)' : '🛡️ + Garantía extendida 1 año (+$15)'}
        </button>
      </div>

      {/* Tarjeta compacta de Graduación vinculada */}
      {!esPublicoGeneral && (
        <div className="bg-slate-50/80 border border-slate-200 rounded-2xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="font-black text-slate-900 text-sm">👓 Graduación del expediente</span>
              <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-[11px] font-bold text-slate-600">
                {safeString(pedidoSeleccionado?.fecha).slice(0, 10) || hoyISO()}
              </span>
              <AyudaInfo
                titulo="Graduación del expediente"
                texto="Muestra la fórmula registrada en la consulta clínica del paciente. Pulsa «Ver conversiones» si deseas revisar la receta de cerca, bifocal o lente de contacto."
                posicion="derecha"
              />
            </div>
            <button
              type="button"
              onClick={() => setMostrarConversionesRx((v) => !v)}
              className="px-3 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-bold text-slate-700"
            >
              {mostrarConversionesRx ? 'Ocultar conversiones' : 'Ver conversiones (Cerca / LC)'}
            </button>
          </div>

          <div className={`grid grid-cols-1 ${mostrarConversionesRx ? 'lg:grid-cols-2' : ''} gap-3`}>
            <div className="bg-white rounded-xl border border-slate-200 p-3">
              <p className="text-xs font-extrabold text-slate-700 mb-2">Visión lejana</p>
              <table className="w-full text-center text-xs">
                <thead className="text-[11px] text-slate-400 border-b">
                  <tr>
                    <th className="py-1">OJO</th>
                    <th className="py-1">ESF</th>
                    <th className="py-1">CIL</th>
                    <th className="py-1">EJE</th>
                    <th className="py-1">ADD</th>
                    <th className="py-1">DIP</th>
                  </tr>
                </thead>
                <tbody className="font-semibold text-slate-800">
                  <tr className="border-b border-slate-100">
                    <td className="py-1.5 font-bold">OD</td>
                    <td>{esfOD}</td>
                    <td>{cilOD}</td>
                    <td>{ejeOD}</td>
                    <td>{addOD}</td>
                    <td>{dipOD}</td>
                  </tr>
                  <tr>
                    <td className="py-1.5 font-bold">OI</td>
                    <td>{esfOI}</td>
                    <td>{cilOI}</td>
                    <td>{ejeOI}</td>
                    <td>{addOI}</td>
                    <td>{dipOI}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            {mostrarConversionesRx && (
              <>
                <div className="bg-white rounded-xl border border-slate-200 p-3">
                  <p className="text-xs font-extrabold text-slate-700 mb-2">Visión cercana</p>
                  <table className="w-full text-center text-xs">
                    <thead className="text-[11px] text-slate-400 border-b">
                      <tr>
                        <th className="py-1">OJO</th>
                        <th className="py-1">ESF</th>
                        <th className="py-1">CIL</th>
                        <th className="py-1">EJE</th>
                        <th className="py-1">ADD</th>
                        <th className="py-1">DIP</th>
                      </tr>
                    </thead>
                    <tbody className="font-semibold text-slate-800">
                      <tr className="border-b border-slate-100">
                        <td className="py-1.5 font-bold">OD</td>
                        <td>{(safeNum(pedidoSeleccionado?.esfera_od) + safeNum(pedidoSeleccionado?.adicion_od)).toFixed(2)}</td>
                        <td>{cilOD}</td>
                        <td>{ejeOD}</td>
                        <td>{addOD}</td>
                        <td>{dipOD}</td>
                      </tr>
                      <tr>
                        <td className="py-1.5 font-bold">OI</td>
                        <td>{(safeNum(pedidoSeleccionado?.esfera_oi) + safeNum(pedidoSeleccionado?.adicion_oi)).toFixed(2)}</td>
                        <td>{cilOI}</td>
                        <td>{ejeOI}</td>
                        <td>{addOI}</td>
                        <td>{dipOI}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <div className="bg-white rounded-xl border border-slate-200 p-3">
                  <p className="text-xs font-extrabold text-slate-700 mb-2">Bifocal / progresivo</p>
                  <table className="w-full text-center text-xs">
                    <thead className="text-[11px] text-slate-400 border-b">
                      <tr>
                        <th className="py-1">OJO</th>
                        <th className="py-1">ESF</th>
                        <th className="py-1">CIL</th>
                        <th className="py-1">EJE</th>
                        <th className="py-1">ADD</th>
                        <th className="py-1">DIP</th>
                      </tr>
                    </thead>
                    <tbody className="font-semibold text-slate-800">
                      <tr className="border-b border-slate-100">
                        <td className="py-1.5 font-bold">OD</td>
                        <td>{esfOD}</td>
                        <td>{cilOD}</td>
                        <td>{ejeOD}</td>
                        <td>{addOD}</td>
                        <td>{dipOD}</td>
                      </tr>
                      <tr>
                        <td className="py-1.5 font-bold">OI</td>
                        <td>{esfOI}</td>
                        <td>{cilOI}</td>
                        <td>{ejeOI}</td>
                        <td>{addOI}</td>
                        <td>{dipOI}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <div className="bg-white rounded-xl border border-slate-200 p-3">
                  <p className="text-xs font-extrabold text-slate-700 mb-2">Lente de contacto</p>
                  <table className="w-full text-center text-xs">
                    <thead className="text-[11px] text-slate-400 border-b">
                      <tr>
                        <th className="py-1">OJO</th>
                        <th className="py-1">ESF</th>
                        <th className="py-1">CIL</th>
                        <th className="py-1">EJE</th>
                        <th className="py-1">ADD</th>
                        <th className="py-1">DIP</th>
                      </tr>
                    </thead>
                    <tbody className="font-semibold text-slate-800">
                      <tr className="border-b border-slate-100">
                        <td className="py-1.5 font-bold">OD</td>
                        <td>{esfOD}</td>
                        <td>{cilOD}</td>
                        <td>{ejeOD}</td>
                        <td>{addOD}</td>
                        <td>{dipOD}</td>
                      </tr>
                      <tr>
                        <td className="py-1.5 font-bold">OI</td>
                        <td>{esfOI}</td>
                        <td>{cilOI}</td>
                        <td>{ejeOI}</td>
                        <td>{addOI}</td>
                        <td>{dipOI}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>

          {safeString(pedidoSeleccionado?.notas_clinicas) && (
            <div className="bg-white rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs text-slate-700">
              <strong>Diagnóstico / notas clínicas:</strong> {safeString(pedidoSeleccionado.notas_clinicas)}
            </div>
          )}
        </div>
      )}

      <CombosPromocionales
        pedido={pedidoSeleccionado}
        listaPrecios={listaPrecios}
        inventario={inventario}
        setPedidoSeleccionado={setPedidoSeleccionado}
        bloqueado={bloqueado}
      />

      {!bloqueado && recomendacionesOpticas.length > 0 && (
        <section
          aria-label="Asistente óptico inteligente"
          className="rounded-2xl border border-teal-200 bg-gradient-to-r from-teal-50/80 via-emerald-50/40 to-white p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <span className="w-7 h-7 rounded-xl bg-teal-700 text-white flex items-center justify-center shrink-0">
                <IconoChispa className="w-4 h-4" />
              </span>
              <div>
                <h3 className="text-xs sm:text-sm font-black text-teal-950">
                  Asistente Óptico VER+ • Sugerencias según fórmula y expediente
                </h3>
                <p className="text-[11px] text-teal-800/85">
                  Pulsa una recomendación para aplicarla y recalcular el precio automáticamente.
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
            {recomendacionesOpticas.map((rec) => (
              <div
                key={rec.id}
                className={`rounded-xl border p-3 flex flex-col justify-between gap-2 transition ${
                  rec.aplicado
                    ? 'bg-emerald-50/70 border-emerald-300'
                    : 'bg-white border-slate-200 hover:border-teal-300'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-teal-700">
                      {rec.categoria}
                    </span>
                    {rec.aplicado && (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black">
                        ✓ Aplicado
                      </span>
                    )}
                  </div>
                  <p className="text-xs sm:text-sm font-black text-slate-900 mt-0.5">{rec.titulo}</p>
                  <p className="text-[11px] text-slate-600 mt-1 leading-snug">{rec.razon}</p>
                </div>

                {!rec.aplicado && (
                  <button
                    type="button"
                    onClick={() => aplicarRecomendacionOptica(rec)}
                    className="w-full py-1.5 px-3 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold transition-colors"
                  >
                    Aplicar {rec.titulo}
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {esPublicoGeneral && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-amber-50 p-4 rounded-xl border border-amber-200">
          <div>
            <label htmlFor="pf-nombre" className="block text-xs sm:text-sm font-bold text-gray-800 mb-1">Nombre (Opcional)</label>
            <input id="pf-nombre" name="nombre" disabled={bloqueado} value={safeString(pedidoSeleccionado.nombre)} onChange={manejarCambioPedido} className="w-full p-2 bg-white border border-gray-300 rounded-lg text-gray-900 text-sm outline-none focus:ring-2 focus:ring-amber-500 disabled:opacity-60" />
          </div>
          <div>
            <label htmlFor="pf-cedula" className="block text-xs sm:text-sm font-bold text-gray-800 mb-1">Cédula (Opcional)</label>
            <input id="pf-cedula" name="cedula" inputMode="numeric" disabled={bloqueado} value={safeString(pedidoSeleccionado.cedula)} onChange={manejarCambioPedido} className="w-full p-2 bg-white border border-gray-300 rounded-lg text-gray-900 text-sm outline-none focus:ring-2 focus:ring-amber-500 disabled:opacity-60" />
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 sm:gap-8">
        <div className="xl:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-6 sm:gap-8">
          <div className="space-y-4">
            {!esPublicoGeneral && (
              <div className="bg-slate-50/80 p-3.5 sm:p-4 rounded-2xl border border-slate-200/90">
                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2 mb-3">
                  <span className="font-bold text-slate-800 whitespace-nowrap text-xs">Cargar receta previa:</span>
                  <select aria-label="Usar medición de una visita anterior" disabled={bloqueado} onChange={cambiarMedicionPedido} className="w-full p-2 bg-white border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-teal-500 font-semibold text-xs text-slate-900 disabled:opacity-60">
                    <option value="">— Seleccionar del Historial Clínico —</option>
                    {medidasPacienteUnicas.map(v => (
                      <option key={v.id || v.fecha} value={v.id}>Fecha: {safeString(v.fecha)} | OD: {safeString(v.esfera_od) || '0'}/{safeString(v.cilindro_od) || '0'} | OI: {safeString(v.esfera_oi) || '0'}/{safeString(v.cilindro_oi) || '0'}</option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2 mb-2.5 border-b border-slate-200 pb-1.5">
                  <div className="flex items-center gap-1.5">
                    <h3 className="font-black text-slate-900 text-xs sm:text-sm uppercase tracking-wider">Medidas para Tallado / Laboratorio</h3>
                    <AyudaInfo
                      titulo="Medidas de Tallado"
                      texto="Medidas exactas que se enviarán en la orden de trabajo al laboratorio óptico. Puedes editarlas aquí sin alterar la historia clínica original."
                      posicion="derecha"
                    />
                  </div>
                  {medidasFaltantes.length === 0 ? (
                    <span className="sm:ml-auto text-center bg-emerald-50 border border-emerald-200 text-emerald-800 px-2.5 py-0.5 rounded-full text-[11px] font-bold">
                      Medidas completas
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={bloqueado}
                      onClick={() => irACampoDeLaOrden(medidasFaltantes[0]?.campo)}
                      title={`Falta escribir: ${medidasFaltantes.map(m => m.etiqueta).join(', ')}. Pulsa para ir a la primera.${sinNingunaMedida ? ' Si el pedido es solo armazón o accesorio, ignóralo.' : ''}`}
                      className="sm:ml-auto text-left bg-amber-100 border border-amber-300 text-amber-900 px-2.5 py-0.5 rounded-full text-[11px] font-bold hover:bg-amber-200 transition-colors disabled:opacity-60"
                    >
                      {sinNingunaMedida
                        ? 'Sin medidas: la orden saldrá sin receta'
                        : `Faltan ${medidasFaltantes.length}: ${medidasFaltantes.slice(0, 2).map(m => m.etiqueta).join(', ')}${medidasFaltantes.length > 2 ? '…' : ''}`}
                    </button>
                  )}
                </div>
                <div className="overflow-x-auto bg-white rounded-xl border border-slate-200 shadow-2xs">
                  <table className="w-full text-center text-xs min-w-[340px] tabular-nums">
                    <thead className="bg-slate-100/90 text-slate-700 font-bold">
                      <tr><th className="p-1.5 border-r border-b border-slate-200">Ojo</th><th className="p-1.5 border-r border-b border-slate-200">Esfera</th><th className="p-1.5 border-r border-b border-slate-200">Cilindro</th><th className="p-1.5 border-r border-b border-slate-200">Eje</th><th className="p-1.5 border-r border-b border-slate-200">Adición</th><th className="p-1.5 border-r border-b border-slate-200">DNP</th><th className="p-1.5 border-b border-slate-200">Altura</th></tr>
                    </thead>
                    <tbody>
                      <tr className="border-b border-slate-200">
                        <td className="p-1.5 border-r border-slate-200 font-black text-teal-900 bg-teal-50/80">OD</td>
                        <td className="p-1 border-r border-slate-100"><input name="esfera_od" disabled={bloqueado} aria-label="Esfera ojo derecho" value={safeString(pedidoSeleccionado.esfera_od)} onChange={manejarCambioPedido} className="w-full text-center outline-none focus:ring-2 focus:ring-teal-500 bg-slate-50 focus:bg-white border border-slate-200 rounded-lg p-1 text-slate-900 font-bold disabled:opacity-60" /></td>
                        <td className="p-1 border-r border-slate-100"><input name="cilindro_od" disabled={bloqueado} aria-label="Cilindro ojo derecho" value={safeString(pedidoSeleccionado.cilindro_od)} onChange={manejarCambioPedido} className="w-full text-center outline-none focus:ring-2 focus:ring-teal-500 bg-slate-50 focus:bg-white border border-slate-200 rounded-lg p-1 text-slate-900 font-bold disabled:opacity-60" /></td>
                        <td className="p-1 border-r border-slate-100"><input name="eje_od" disabled={bloqueado} aria-label="Eje ojo derecho" value={safeString(pedidoSeleccionado.eje_od)} onChange={manejarCambioPedido} className="w-full text-center outline-none focus:ring-2 focus:ring-teal-500 bg-slate-50 focus:bg-white border border-slate-200 rounded-lg p-1 text-slate-900 font-semibold disabled:opacity-60" /></td>
                        <td className="p-1 border-r border-slate-100"><input name="adicion_od" disabled={bloqueado} aria-label="Adición ojo derecho" value={safeString(pedidoSeleccionado.adicion_od)} onChange={manejarCambioPedido} className="w-full text-center outline-none focus:ring-2 focus:ring-teal-500 bg-slate-50 focus:bg-white border border-slate-200 rounded-lg p-1 text-slate-900 font-semibold disabled:opacity-60" /></td>
                        <td className="p-1 border-r border-slate-100"><input name="dnp_od" disabled={bloqueado} aria-label="Distancia naso-pupilar ojo derecho" value={safeString(pedidoSeleccionado.dnp_od)} onChange={manejarCambioPedido} className="w-full text-center outline-none focus:ring-2 focus:ring-teal-500 bg-slate-50 focus:bg-white border border-slate-200 rounded-lg p-1 text-slate-900 font-semibold disabled:opacity-60" /></td>
                        <td className="p-1"><input name="altura_od" disabled={bloqueado} aria-label="Altura de montaje ojo derecho" value={safeString(pedidoSeleccionado.altura_od)} onChange={manejarCambioPedido} className={`w-full text-center outline-none focus:ring-2 focus:ring-teal-500 border rounded-lg p-1 font-bold disabled:opacity-60 ${safeNum(pedidoSeleccionado.adicion_od) !== 0 && !pedidoSeleccionado.altura_od ? 'bg-rose-50 border-rose-400 placeholder-rose-600 text-rose-900' : 'bg-teal-50/70 border-teal-200 text-teal-950'}`} placeholder={safeNum(pedidoSeleccionado.adicion_od) !== 0 ? 'Req.' : '—'} /></td>
                      </tr>
                      <tr>
                        <td className="p-1.5 border-r border-slate-200 font-black text-sky-900 bg-sky-50/80">OI</td>
                        <td className="p-1 border-r border-slate-100"><input name="esfera_oi" disabled={bloqueado} aria-label="Esfera ojo izquierdo" value={safeString(pedidoSeleccionado.esfera_oi)} onChange={manejarCambioPedido} className="w-full text-center outline-none focus:ring-2 focus:ring-teal-500 bg-slate-50 focus:bg-white border border-slate-200 rounded-lg p-1 text-slate-900 font-bold disabled:opacity-60" /></td>
                        <td className="p-1 border-r border-slate-100"><input name="cilindro_oi" disabled={bloqueado} aria-label="Cilindro ojo izquierdo" value={safeString(pedidoSeleccionado.cilindro_oi)} onChange={manejarCambioPedido} className="w-full text-center outline-none focus:ring-2 focus:ring-teal-500 bg-slate-50 focus:bg-white border border-slate-200 rounded-lg p-1 text-slate-900 font-bold disabled:opacity-60" /></td>
                        <td className="p-1 border-r border-slate-100"><input name="eje_oi" disabled={bloqueado} aria-label="Eje ojo izquierdo" value={safeString(pedidoSeleccionado.eje_oi)} onChange={manejarCambioPedido} className="w-full text-center outline-none focus:ring-2 focus:ring-teal-500 bg-slate-50 focus:bg-white border border-slate-200 rounded-lg p-1 text-slate-900 font-semibold disabled:opacity-60" /></td>
                        <td className="p-1 border-r border-slate-100"><input name="adicion_oi" disabled={bloqueado} aria-label="Adición ojo izquierdo" value={safeString(pedidoSeleccionado.adicion_oi)} onChange={manejarCambioPedido} className="w-full text-center outline-none focus:ring-2 focus:ring-teal-500 bg-slate-50 focus:bg-white border border-slate-200 rounded-lg p-1 text-slate-900 font-semibold disabled:opacity-60" /></td>
                        <td className="p-1 border-r border-slate-100"><input name="dnp_oi" disabled={bloqueado} aria-label="Distancia naso-pupilar ojo izquierdo" value={safeString(pedidoSeleccionado.dnp_oi)} onChange={manejarCambioPedido} className="w-full text-center outline-none focus:ring-2 focus:ring-teal-500 bg-slate-50 focus:bg-white border border-slate-200 rounded-lg p-1 text-slate-900 font-semibold disabled:opacity-60" /></td>
                        <td className="p-1"><input name="altura_oi" disabled={bloqueado} aria-label="Altura de montaje ojo izquierdo" value={safeString(pedidoSeleccionado.altura_oi)} onChange={manejarCambioPedido} className={`w-full text-center outline-none focus:ring-2 focus:ring-teal-500 border rounded-lg p-1 font-bold disabled:opacity-60 ${safeNum(pedidoSeleccionado.adicion_oi) !== 0 && !pedidoSeleccionado.altura_oi ? 'bg-rose-50 border-rose-400 placeholder-rose-600 text-rose-900' : 'bg-sky-50/70 border-sky-200 text-sky-950'}`} placeholder={safeNum(pedidoSeleccionado.adicion_oi) !== 0 ? 'Req.' : '—'} /></td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div>
              <h3 className="font-bold text-indigo-900 border-b pb-1 mb-2 text-sm sm:text-base">1. Lente y Material</h3>
              <select name="tipo_lente" disabled={bloqueado} aria-label="Tipo de lente" value={safeString(pedidoSeleccionado.tipo_lente)} onChange={manejarCambioPedido} className="w-full p-2.5 mb-3 bg-gray-50 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-teal-500 font-semibold text-gray-900 text-sm disabled:opacity-60">
                <option value="">-- Seleccionar Tipo de Lente --</option>
                <option value="Monofocal">Monofocal</option>
                <option value="Bifocal">Bifocal</option>
                <option value="Ocupacional">Ocupacional</option>
                <option value="Progresivo">Progresivo</option>
                <option value="Lente de Contacto">Lente de Contacto</option>
              </select>
              <div className="flex flex-wrap gap-2.5 sm:gap-3 mb-3 text-xs sm:text-sm">
                {[
                  { id: 'Plástico', label: `Plástico ${etiquetaPrecioBase('Plástico', 20)}`.trim() },
                  { id: 'Policarbonato', label: `Policarbonato ${etiquetaPrecioBase('Policarbonato', 30)}`.trim() },
                  { id: 'Reducido', label: `Reducido ${etiquetaPrecioBase('Reducido', 50)}`.trim() },
                  { id: 'Hiperreducido', label: `Hiperreducido ${etiquetaPrecioBase('Hiperreducido', 70)}`.trim() },
                  { id: 'Otros', label: 'Otros' }
                ].map(mat => (
                  <label key={mat.id} className="flex items-center gap-1.5 cursor-pointer font-medium text-gray-800">
                    <input type="radio" disabled={bloqueado} name="material_lente" value={mat.id} checked={pedidoSeleccionado.material_lente === mat.id} onChange={manejarCambioPedido} /> {mat.label}
                  </label>
                ))}
              </div>
              {pedidoSeleccionado.material_lente === 'Otros' && (
                <input name="material_nota" disabled={bloqueado} aria-label="Nota del material, cuando se elige Otros" value={safeString(pedidoSeleccionado.material_nota)} onChange={manejarCambioPedido} type="text" className="w-full p-2 bg-gray-50 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-teal-500 text-sm mb-2 text-gray-900 disabled:opacity-60" placeholder="Especifique el material y precio..." />
              )}
            </div>

            <div>
              <h3 className="font-bold text-indigo-900 border-b pb-1 mb-2 text-sm sm:text-base">2. Tratamientos</h3>
              <div className="space-y-2 text-xs sm:text-sm bg-gray-50 p-3 rounded-lg border border-gray-200">
                <label className="flex items-center gap-2 cursor-pointer font-bold text-gray-800 pb-2 border-b border-gray-200"><input type="checkbox" disabled={bloqueado} name="tratam_ninguno" checked={pedidoSeleccionado.tratam_ninguno === 'SI'} onChange={manejarCambioPedido} /> NINGUNO / BLANCO</label>
                <label className="flex items-center gap-2 cursor-pointer text-gray-800"><input type="checkbox" disabled={bloqueado} name="tratam_ar" checked={pedidoSeleccionado.tratam_ar === 'SI'} onChange={manejarCambioPedido} /> Antirreflejo Verde <span className="text-green-700 font-bold ml-1">{etiquetaPrecioBase('AR Verde', 20)}</span></label>
                <label className="flex items-center gap-2 cursor-pointer text-gray-800"><input type="checkbox" disabled={bloqueado} name="tratam_ar_azul" checked={pedidoSeleccionado.tratam_ar_azul === 'SI'} onChange={manejarCambioPedido} /> Antirreflejo Azul <span className="text-green-700 font-bold ml-1">{etiquetaPrecioBase('AR Azul', 20)}</span></label>
                <label className="flex items-center gap-2 cursor-pointer text-gray-800"><input type="checkbox" disabled={bloqueado} name="tratam_azul" checked={pedidoSeleccionado.tratam_azul === 'SI'} onChange={manejarCambioPedido} /> Filtro Azul <span className="text-green-700 font-bold ml-1">{etiquetaPrecioBase('Filtro Azul', 35)}</span></label>
                <div className="flex items-center gap-2">
                  <label className="flex items-center gap-2 cursor-pointer text-gray-800"><input type="checkbox" disabled={bloqueado} name="tratam_tinturado" checked={pedidoSeleccionado.tratam_tinturado === 'SI'} onChange={manejarCambioPedido} /> Tinturado <span className="text-green-700 font-bold ml-1">{etiquetaPrecioBase('Tinturado', 20)}</span></label>
                  {pedidoSeleccionado.tratam_tinturado === 'SI' && <input name="tratam_tinturado_nota" disabled={bloqueado} aria-label="Nota del tratamiento tinturado" value={safeString(pedidoSeleccionado.tratam_tinturado_nota)} onChange={manejarCambioPedido} type="text" className="flex-1 p-1 bg-white border border-gray-300 rounded outline-none focus:ring-2 focus:ring-teal-500 text-xs text-gray-900 disabled:opacity-60" placeholder="Color/Muestra..." />}
                </div>
                <div className="flex items-center gap-2">
                  <label className="flex items-center gap-2 cursor-pointer text-gray-800"><input type="checkbox" disabled={bloqueado} name="tratam_foto" checked={pedidoSeleccionado.tratam_foto === 'SI'} onChange={manejarCambioPedido} /> Fotocromático <span className="text-green-700 font-bold ml-1">{etiquetaPrecioBase('Fotocromático', 55)}</span></label>
                  {pedidoSeleccionado.tratam_foto === 'SI' && <input name="tratam_foto_nota" disabled={bloqueado} aria-label="Nota del tratamiento fotocromático" value={safeString(pedidoSeleccionado.tratam_foto_nota)} onChange={manejarCambioPedido} type="text" className="flex-1 p-1 bg-white border border-gray-300 rounded outline-none focus:ring-2 focus:ring-teal-500 text-xs text-gray-900 disabled:opacity-60" placeholder="Color..." />}
                </div>
                <div className="flex items-center gap-2">
                  <label className="flex items-center gap-2 cursor-pointer text-gray-800"><input type="checkbox" disabled={bloqueado} name="tratam_trans" checked={pedidoSeleccionado.tratam_trans === 'SI'} onChange={manejarCambioPedido} /> Transition <span className="text-green-700 font-bold ml-1">{etiquetaPrecioBase('Transition', 100)}</span></label>
                  {pedidoSeleccionado.tratam_trans === 'SI' && <input name="tratam_trans_nota" disabled={bloqueado} aria-label="Nota del tratamiento transition" value={safeString(pedidoSeleccionado.tratam_trans_nota)} onChange={manejarCambioPedido} type="text" className="flex-1 p-1 bg-white border border-gray-300 rounded outline-none focus:ring-2 focus:ring-teal-500 text-xs text-gray-900 disabled:opacity-60" placeholder="Color..." />}
                </div>
              </div>
            </div>

            <div>
              <h3 className="text-sm sm:text-base font-bold text-teal-900 mb-2 border-b pb-1">Observaciones / Laboratorio</h3>
              <textarea name="notas" disabled={bloqueado} aria-label="Notas del pedido" value={safeString(pedidoSeleccionado.notas)} onChange={manejarCambioPedido} className="w-full h-16 p-2 bg-gray-50 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500 resize-none text-xs sm:text-sm text-gray-900 disabled:opacity-60"></textarea>
            </div>
          </div>

          <div className="space-y-4">
            <h3 className="font-bold text-indigo-900 border-b pb-1 text-sm sm:text-base">3. Armazón (Opcional)</h3>
            <div>
              <label className="block text-xs sm:text-sm font-bold text-gray-800 mb-1">Código de Armazón <span className="text-xs text-gray-600 font-normal">(2905 = Del Paciente)</span></label>
              <div className="flex gap-2 items-center flex-wrap">
                <input
                  name="codigo_armazon" aria-label="Código del armazón con autocompletado"
                  list="lista-armazones"
                  disabled={bloqueado}
                  value={safeString(pedidoSeleccionado.codigo_armazon)}
                  onChange={manejarCambioPedido}
                  type="text"
                  className="flex-1 p-2 bg-indigo-50 border border-indigo-200 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500 font-bold uppercase text-gray-900 text-sm disabled:opacity-60"
                  placeholder="Escriba código..."
                />
                <datalist id="lista-armazones">
                  {armazonesDisponibles.map(i => (
                    <option key={i.id} value={i.codigo}>
                      {i.tipo_armazon} ({i.material}) - ${safeNum(i.precio).toFixed(2)}
                    </option>
                  ))}
                  <option value="2905">Armazón del Paciente - $0.00</option>
                </datalist>
                {precioArmazonUI > 0 && <span className="text-green-800 font-bold bg-green-100 px-3 py-1.5 rounded-lg shadow-sm whitespace-nowrap border border-green-300 text-xs sm:text-sm">[+${precioArmazonUI.toFixed(2)}]</span>}
                {safeString(pedidoSeleccionado.codigo_armazon) === '2905' && <span className="bg-amber-100 text-amber-900 px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap border border-amber-300">Armazón del Paciente</span>}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-gray-800 mb-1">Tipo de Armazón</label>
                <select name="tipo_armazon" disabled={bloqueado} aria-label="Tipo de armazón" value={safeString(pedidoSeleccionado.tipo_armazon)} onChange={manejarCambioPedido} className="w-full p-2 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-teal-500 text-xs sm:text-sm text-gray-900 bg-white disabled:opacity-60">
                  <option value="">Seleccionar...</option>
                  <option value="Completo">Completo</option>
                  <option value="Semi al Aire">Semi al Aire</option>
                  <option value="Al Aire">Al Aire</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs sm:text-sm font-bold text-gray-800 mb-1">Parámetros del Armazón</label>
              <div className="grid grid-cols-4 gap-2">
                <div><input name="param_horizontal" inputMode="decimal" disabled={bloqueado} aria-label="Parámetro horizontal del armazón" value={safeString(pedidoSeleccionado.param_horizontal)} onChange={manejarCambioPedido} className="w-full p-1.5 sm:p-2 border border-gray-300 rounded text-center text-xs sm:text-sm placeholder-gray-500 text-gray-900 font-semibold disabled:opacity-60" placeholder="Horiz." title="Horizontal"/></div>
                <div><input name="param_puente" inputMode="decimal" disabled={bloqueado} aria-label="Puente del armazón" value={safeString(pedidoSeleccionado.param_puente)} onChange={manejarCambioPedido} className="w-full p-1.5 sm:p-2 border border-gray-300 rounded text-center text-xs sm:text-sm placeholder-gray-500 text-gray-900 font-semibold disabled:opacity-60" placeholder="Puent." title="Puente"/></div>
                <div><input name="param_vertical" inputMode="decimal" disabled={bloqueado} aria-label="Parámetro vertical del armazón" value={safeString(pedidoSeleccionado.param_vertical)} onChange={manejarCambioPedido} className="w-full p-1.5 sm:p-2 border border-gray-300 rounded text-center text-xs sm:text-sm placeholder-gray-500 text-gray-900 font-semibold disabled:opacity-60" placeholder="Verti." title="Vertical"/></div>
                <div><input name="param_diagonal" inputMode="decimal" disabled={bloqueado} aria-label="Diámetro mayor del armazón" value={safeString(pedidoSeleccionado.param_diagonal)} onChange={manejarCambioPedido} className="w-full p-1.5 sm:p-2 border border-gray-300 rounded text-center text-xs sm:text-sm placeholder-gray-500 text-gray-900 font-semibold disabled:opacity-60" placeholder="D.Mayor" title="Diámetro Mayor"/></div>
              </div>
            </div>

            <h3 className="font-bold text-indigo-900 border-b pb-1 mt-6 text-sm sm:text-base">4. Accesorio (Opcional)</h3>
            <div>
              <select name="accesorio_id" disabled={bloqueado} aria-label="Accesorio seleccionado" value={safeString(pedidoSeleccionado.accesorio_id)} onChange={manejarCambioPedido} className="w-full p-2.5 border border-indigo-200 rounded-lg outline-none focus:ring-2 focus:ring-teal-500 font-semibold bg-indigo-50/50 text-xs sm:text-sm text-gray-900 disabled:opacity-60">
                <option value="">-- Sin Accesorio --</option>
                {(inventario || []).filter(i => i && i.categoria === 'Accesorio').map(acc => (
                  <option key={acc.id} value={acc.id} disabled={safeNum(acc.stock) <= 0 && String(acc.id) !== String(accesorioOriginalId)}>
                    {acc.nombre_accesorio} - ${safeNum(acc.precio).toFixed(2)} {safeNum(acc.stock) <= 0 && String(acc.id) !== String(accesorioOriginalId) ? '[AGOTADO]' : `[Stock: ${String(acc.id) === String(accesorioOriginalId) ? safeNum(acc.stock) + 1 : acc.stock}]`}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center justify-between border-b border-slate-200 pb-1.5 mt-6 bg-slate-100/90 px-3 py-2 rounded-t-xl">
              <h3 className="font-black text-slate-800 text-xs uppercase tracking-wider">5. Costos Internos de Laboratorio (Solo Control Interno)</h3>
              <AyudaInfo
                titulo="Costos Internos"
                texto="Valores confidenciales de taller para calcular tu margen y utilidad neta real en Caja y Reportes. Nunca se imprimen en el recibo del cliente."
                posicion="izquierda"
              />
            </div>
            <div className="bg-slate-50/90 p-3.5 rounded-b-xl border border-t-0 border-slate-200 space-y-3 mb-6">
              <p className="text-[11px] text-slate-600 mb-2 font-medium">Valores confidenciales para calcular utilidad neta real en Reportes (no aparecen en recibos).</p>
              <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                <div><label htmlFor="pf-costo_lunas_int" className="block text-xs font-bold text-slate-700 mb-1">Costo Lunas ($)</label><input id="pf-costo_lunas_int" disabled={bloqueado} name="costo_lunas_int" value={safeString(pedidoSeleccionado.costo_lunas_int)} onChange={manejarCambioPedido} type="number" step="0.01" className="w-full p-1.5 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-teal-500 text-xs sm:text-sm text-slate-900 font-semibold bg-white disabled:opacity-60" placeholder="0.00" /></div>
                <div><label htmlFor="pf-costo_tratamientos_int" className="block text-xs font-bold text-slate-700 mb-1">Tratamientos ($)</label><input id="pf-costo_tratamientos_int" disabled={bloqueado} name="costo_tratamientos_int" value={safeString(pedidoSeleccionado.costo_tratamientos_int)} onChange={manejarCambioPedido} type="number" step="0.01" className="w-full p-1.5 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-teal-500 text-xs sm:text-sm text-slate-900 font-semibold bg-white disabled:opacity-60" placeholder="0.00" /></div>
                <div><label htmlFor="pf-costo_armazon_int" className="block text-xs font-bold text-slate-700 mb-1">Costo Armazón ($)</label><input id="pf-costo_armazon_int" disabled={bloqueado} name="costo_armazon_int" value={safeString(pedidoSeleccionado.costo_armazon_int)} onChange={manejarCambioPedido} type="number" step="0.01" className="w-full p-1.5 bg-slate-100 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-teal-500 text-xs sm:text-sm text-slate-700 font-semibold disabled:opacity-60" placeholder="Auto" /></div>
                <div><label htmlFor="pf-costo_accesorio_int" className="block text-xs font-bold text-slate-700 mb-1">Costo Accesorio ($)</label><input id="pf-costo_accesorio_int" disabled={bloqueado} name="costo_accesorio_int" value={safeString(pedidoSeleccionado.costo_accesorio_int)} onChange={manejarCambioPedido} type="number" step="0.01" className="w-full p-1.5 bg-slate-100 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-teal-500 text-xs sm:text-sm text-slate-700 font-semibold disabled:opacity-60" placeholder="Auto" /></div>
                <div><label htmlFor="pf-costo_varios_int" className="block text-xs font-bold text-slate-700 mb-1">Gastos Varios ($)</label><input id="pf-costo_varios_int" disabled={bloqueado} name="costo_varios_int" value={safeString(pedidoSeleccionado.costo_varios_int)} onChange={manejarCambioPedido} type="number" step="0.01" className="w-full p-1.5 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-teal-500 text-xs sm:text-sm font-bold text-slate-900 bg-white disabled:opacity-60" placeholder="Envío..." /></div>
              </div>
              <div className="text-right pt-2 border-t border-slate-200">
                <span className="text-xs sm:text-sm font-black text-slate-800 tabular-nums">Total Costo Interno: ${costoTotalInterno.toFixed(2)}</span>
              </div>
            </div>

            <h3 className="font-bold text-indigo-900 border-b pb-1 mt-6 text-sm sm:text-base">6. Finanzas y Control de Abonos</h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
              <div>
                <label className="block text-xs sm:text-sm font-bold text-gray-800 mb-1">Costo Base ($)</label>
                <div className="flex gap-2">
                  <input name="venta" disabled={bloqueado} aria-label="Costo base de la venta en dólares" value={safeString(pedidoSeleccionado.venta)} onChange={manejarCambioPedido} type="number" step="0.01" className="w-full p-2 sm:p-2.5 bg-gray-50 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-teal-500 font-black text-indigo-950 text-base disabled:opacity-60" />
                  <button type="button" disabled={bloqueado} onClick={forzarRecalculo} title="Volver a calcular automáticamente" className="bg-indigo-100 hover:bg-indigo-200 text-indigo-900 p-2 sm:p-2.5 rounded-lg font-bold border border-indigo-300 transition-colors disabled:opacity-50">♻️</button>
                </div>
              </div>
              <div>
                <label className="block text-xs sm:text-sm font-bold text-gray-800 mb-1">Descuento (%)</label>
                <input name="descuento" disabled={bloqueado} aria-label="Descuento aplicado en porcentaje" type="number" min="0" max="100" step="0.01" value={safeString(pedidoSeleccionado.descuento)} onChange={manejarCambioPedido} placeholder="%" className="w-full p-2 sm:p-2.5 bg-gray-50 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-teal-500 font-bold text-indigo-800 text-base disabled:opacity-60" />
                <p className="text-xs text-gray-600 mt-1">Descuento: <span className="font-bold text-gray-800">-${pMontoDescuento.toFixed(2)}</span> &middot; Costo final: <span className="font-black text-emerald-700">${pFinal.toFixed(2)}</span></p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 bg-indigo-50/60 border border-indigo-200 rounded-xl p-2.5">
              <input
                type="text"
                aria-label="Código de cupón o convenio"
                value={codigoPromo}
                onChange={(e) => setCodigoPromo(e.target.value)}
                placeholder="Código cupón o convenio empresarial…"
                className="flex-1 px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white text-xs font-semibold text-slate-900"
              />
              <button
                type="button"
                onClick={aplicarPromoOConvenio}
                className="px-3 py-1.5 rounded-lg bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-bold"
              >
                Aplicar convenio / cupón
              </button>
            </div>

            {/* GESTIÓN DE PAGOS REDISEÑADA Y CLARA */}
            <div className="bg-emerald-50/60 border border-emerald-200 p-4 rounded-2xl mb-4 space-y-4">
              <div className="flex flex-wrap justify-between items-center gap-2 border-b border-emerald-200 pb-2">
                <div className="flex items-center gap-1.5">
                  <h4 className="font-black text-emerald-950 text-sm sm:text-base">Gestión de Pagos</h4>
                  <AyudaInfo
                    titulo="Gestión de Pagos"
                    texto="Escribe el monto en dólares ($) que abona el cliente hoy, elige la forma de pago (Efectivo, Transferencia, Tarjeta o Convenio) y pulsa «Registrar Abono» o guarda directamente el pedido."
                    posicion="derecha"
                  />
                </div>
                {pSaldo > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setNuevoAbonoMonto((pSaldo / 2).toFixed(2))}
                      className="text-[11px] font-bold text-slate-700 bg-white border border-slate-300 px-2.5 py-1 rounded-lg hover:bg-slate-50"
                    >
                      50% (${(pSaldo / 2).toFixed(2)})
                    </button>
                    <button
                      type="button"
                      onClick={() => setNuevoAbonoMonto(pSaldo.toFixed(2))}
                      className="text-[11px] font-bold text-teal-900 bg-white border border-teal-300 px-2.5 py-1 rounded-lg hover:bg-teal-50"
                    >
                      Cobrar todo (${pSaldo.toFixed(2)})
                    </button>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label htmlFor="pf-monto-abono" className="block text-xs font-bold text-slate-800 mb-1">
                        Monto a abonar ($)
                      </label>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 font-black text-emerald-800 text-sm">$</span>
                        <input
                          id="pf-monto-abono"
                          aria-label="Monto del abono a registrar"
                          disabled={bloqueado}
                          type="number"
                          step="0.01"
                          min="0"
                          value={nuevoAbonoMonto}
                          onChange={e => setNuevoAbonoMonto(e.target.value)}
                          className="w-full pl-7 pr-2.5 py-2 border border-emerald-300 rounded-xl outline-none focus:ring-2 focus:ring-teal-500 font-black text-emerald-900 bg-white text-sm disabled:opacity-60"
                          placeholder="0.00"
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="pf-forma-pago" className="block text-xs font-bold text-slate-800 mb-1">
                        Método de pago
                      </label>
                      <select
                        id="pf-forma-pago"
                        aria-label="Forma de pago del abono"
                        disabled={bloqueado}
                        value={nuevoAbonoForma}
                        onChange={e => setNuevoAbonoForma(e.target.value)}
                        className="w-full p-2 border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-teal-500 text-xs bg-white text-slate-900 font-bold disabled:opacity-60 h-[38px]"
                      >
                        <option value="Efectivo">💵 Efectivo</option>
                        <option value="Transferencia">🏦 Transferencia</option>
                        <option value="Tarjeta Débito">💳 Tarjeta Débito</option>
                        <option value="Tarjeta Crédito">💳 Tarjeta Crédito</option>
                        <option value="Convenio">🏢 Convenio / Rol</option>
                      </select>
                    </div>
                  </div>

                  {nuevoAbonoForma !== 'Efectivo' && (
                    <div>
                      <label htmlFor="pf-ref-abono" className="block text-xs font-bold text-slate-700 mb-1">
                        Comprobante / Referencia (Opcional)
                      </label>
                      <input
                        id="pf-ref-abono"
                        aria-label="Nota o referencia del abono"
                        disabled={bloqueado}
                        type="text"
                        value={nuevoAbonoNota}
                        onChange={e => setNuevoAbonoNota(e.target.value)}
                        className="w-full p-2 border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-teal-500 text-xs bg-white text-slate-900 disabled:opacity-60"
                        placeholder="Nro. transferencia, lote tarjeta o empresa..."
                      />
                    </div>
                  )}

                  {nuevoAbonoForma === 'Transferencia' && (
                    <div className="bg-indigo-50 border border-indigo-200 p-2.5 rounded-xl text-xs space-y-1">
                      <label className="block font-bold text-indigo-950">📎 Adjuntar captura de transferencia</label>
                      <input type="file" accept="image/*" disabled={bloqueado} aria-label="Adjuntar captura de la transferencia" onChange={e => setImagenComprobante(e.target.files[0])} className="w-full text-xs text-gray-700 file:mr-2 file:py-1 file:px-2.5 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-indigo-600 file:text-white hover:file:bg-indigo-700 disabled:opacity-60" />
                    </div>
                  )}

                  <button type="button" onClick={registrarAbono} disabled={bloqueado} className="w-full bg-emerald-700 hover:bg-emerald-800 text-white font-bold py-2.5 rounded-xl text-xs sm:text-sm shadow-sm transition-all active:scale-95 disabled:bg-gray-400 disabled:cursor-not-allowed">
                    {subiendoComprobante ? "Guardando comprobante..." : "➕ Registrar Abono"}
                  </button>

                  {avisoComprobante && (
                    <div className="w-full bg-amber-50 border border-amber-300 text-amber-900 text-xs font-bold px-2.5 py-2 rounded-lg">
                      ⏳ {avisoComprobante}
                    </div>
                  )}
                </div>

                <div className="bg-white p-3.5 rounded-xl border border-emerald-200 shadow-2xs flex flex-col justify-between space-y-2">
                  <div>
                    <div className="flex justify-between items-center mb-1">
                      <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wide">Total Abonado</label>
                      <BotonComprobante
                        ruta={pedidoSeleccionado.comprobante_url}
                        refId={pedidoSeleccionado.pedido_id || pedidoSeleccionado.id}
                        className="text-xs font-bold px-2.5 py-0.5 rounded-full flex items-center gap-1 bg-indigo-100 text-indigo-800 hover:bg-indigo-200 border border-indigo-200"
                      >
                        👁️ Ver Comprobante
                      </BotonComprobante>
                    </div>
                    <div className="flex items-baseline gap-2 mb-2">
                      <span className="text-2xl font-black text-emerald-700 tabular-nums">${safeNum(pedidoSeleccionado.abono).toFixed(2)}</span>
                      <span className="text-xs text-slate-500 font-medium">(Acumulado)</span>
                    </div>
                    <textarea name="pago_nota" disabled={bloqueado} aria-label="Nota o referencia del pago" value={safeString(pedidoSeleccionado.pago_nota)} onChange={manejarCambioPedido} className="w-full min-h-[58px] p-2 bg-slate-50 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-teal-500 resize-none text-xs font-mono text-slate-800 disabled:opacity-60" placeholder="Historial de abonos registrados..."></textarea>
                  </div>

                  <div className="border-t border-slate-100 pt-1.5">
                    <button
                      type="button"
                      onClick={() => setMostrarCorreccionManual((v) => !v)}
                      className="text-[11px] font-bold text-slate-500 hover:text-slate-800"
                    >
                      {mostrarCorreccionManual ? '▾ Ocultar ajuste manual' : '▸ Ajuste manual de acumulado'}
                    </button>
                    {mostrarCorreccionManual && (
                      <div className="mt-1.5 flex items-center justify-between gap-2">
                        <span className="text-[11px] text-slate-600 font-medium">Monto total abonado ($):</span>
                        <input name="abono" disabled={bloqueado} aria-label="Monto abonado anteriormente" value={safeString(pedidoSeleccionado.abono)} onChange={manejarCambioPedido} type="number" step="0.01" className="w-24 p-1 border border-slate-300 rounded-lg text-xs text-right outline-none focus:ring-2 focus:ring-teal-500 bg-slate-50 text-slate-900 font-bold disabled:opacity-60" />
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center bg-indigo-50 p-3 sm:p-4 rounded-xl border border-indigo-100 gap-3">
              <select name="estado" disabled={bloqueado} aria-label="Estado de la venta" value={safeString(pedidoSeleccionado.estado)} onChange={manejarCambioPedido} className="p-2 bg-white border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-teal-500 font-bold text-xs sm:text-sm text-gray-900 w-full sm:w-auto disabled:opacity-60">
                <option value="Ninguno">Estado: Ninguno</option>
                <option value="En laboratorio">🟡 En Laboratorio</option>
                <option value="Listo para Entrega">🔵 Listo para Entrega</option>
                <option value="Entregado">🟢 Entregado</option>
              </select>
              <div className="text-left sm:text-right w-full sm:w-auto">
                <span className="text-xs font-bold text-gray-600 uppercase">Costo Final: ${pFinal.toFixed(2)}</span><br/>
                <span className="text-xs sm:text-sm font-bold text-gray-700">Saldo Pendiente: </span>
                <span className="text-xl sm:text-2xl font-black text-red-600">${Math.max(0, pSaldo).toFixed(2)}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Columna derecha tipo POS con resumen y cobro rápido */}
        <aside className="bg-slate-50 border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4 self-start sticky top-20">
          <div className="flex gap-1 bg-white p-1 rounded-xl border border-slate-200">
            {[
              { id: 'publico', label: 'Público' },
              { id: 'examen', label: 'Examen' },
              { id: 'articulos', label: 'Artículos' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setPestanaCarrito(tab.id)}
                className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition ${
                  pestanaCarrito === tab.id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="space-y-1.5 text-xs border-b border-slate-200 pb-3">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal</span>
              <span className="font-bold text-slate-900 tabular-nums">${pVenta.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Descuento ({pDesc}%)</span>
              <span className="font-bold text-slate-900 tabular-nums">-${pMontoDescuento.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-base font-black text-slate-950 pt-1 border-t border-slate-200">
              <span>Total</span>
              <span className="tabular-nums">${pFinal.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-xs font-bold text-emerald-700">
              <span>Abonado</span>
              <span className="tabular-nums">${pAbono.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-xs font-bold text-rose-600">
              <span>Saldo pendiente</span>
              <span className="tabular-nums">${Math.max(0, pSaldo).toFixed(2)}</span>
            </div>
          </div>

          <div className="space-y-2">
            <button
              type="button"
              onClick={ejecutarGuardado}
              disabled={bloqueado}
              className="w-full py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-black shadow-xs disabled:opacity-50"
            >
              {procesando ? 'Guardando...' : modoDocumento === 'cotizacion' ? 'Guardar cotización' : 'Guardar y cobrar pedido'}
            </button>
            {modoDocumento !== 'cotizacion' && (
              <button
                type="button"
                onClick={guardarComoCotizacion}
                disabled={bloqueado}
                className="w-full py-2 px-4 rounded-xl bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-xs font-bold"
              >
                Guardar como cotización
              </button>
            )}
          </div>

          <div className="rounded-xl bg-amber-50/80 border border-amber-200 p-3 text-[11px] text-amber-950 leading-relaxed">
            {pestanaCarrito === 'publico'
              ? 'Venta directa / mostrador. No se ligará a un examen ni generará orden de laboratorio.'
              : pestanaCarrito === 'examen'
              ? 'Venta ligada a examen. Quedará disponible para generar la orden de laboratorio.'
              : 'Agrega armazón, lunas, tratamientos o accesorios para armar el presupuesto del paciente.'}
          </div>
        </aside>
      </div>

      <div className="fixed bottom-0 left-0 right-0 bg-white/95 backdrop-blur-md border-t border-slate-200 shadow-2xl px-4 sm:px-6 py-2.5 sm:py-3 z-40 flex flex-wrap items-center justify-between gap-2 sm:gap-3">
        <div className="flex items-center gap-4 sm:gap-8">
          <div>
            <span className="block text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-wider">Total Venta</span>
            <span className="text-lg sm:text-xl font-black text-slate-900 tabular-nums">${pFinal.toFixed(2)}</span>
          </div>
          <div>
            <span className="block text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-wider">Saldo Pendiente</span>
            <span className={`text-lg sm:text-xl font-black tabular-nums ${pSaldo > 0 ? 'text-rose-600' : 'text-emerald-700'}`}>${Math.max(0, pSaldo).toFixed(2)}</span>
          </div>
        </div>
        <button
          type="button"
          onClick={ejecutarGuardado}
          disabled={bloqueado}
          className={`px-6 sm:px-8 py-2.5 sm:py-3 rounded-xl font-black text-sm sm:text-base text-white shadow-md transition-all ${
            bloqueado
              ? 'bg-slate-400 cursor-not-allowed'
              : modoDocumento === 'cotizacion'
              ? 'bg-amber-600 hover:bg-amber-700 active:scale-95'
              : 'bg-teal-700 hover:bg-teal-800 active:scale-95'
          }`}
        >
          {procesando ? 'Guardando...' : modoDocumento === 'cotizacion' ? 'Guardar Cotización' : 'Guardar Pedido'}
        </button>
      </div>
    </div>
  );
}