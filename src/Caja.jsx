import { useState, useEffect, useMemo } from 'react';
import { localDb, createUuid, nowIso } from './localDb';
import { hoyISO } from './fichaClinica';
import { safeNum, safeString } from './utilidades';
import { esc } from './escape';
import { mostrarAviso } from './avisos';
import { IconoCaja, IconoImprimir } from './componentes/Iconos.jsx';
import {
  obtenerJornadaAbierta,
  listarJornadasCaja,
  abrirCajaRemota,
  registrarMovimientoCajaRemoto,
  cerrarCajaRemota,
  fechaLocalEcuadorISO,
} from './servicios/sincronizacionBloque1';

const KEY_TURNO = 'caja_turno_actual';
const KEY_CIERRES = 'caja_historial_cierres';

const imprimirHtml = (titulo, cuerpoHtml) => {
  const win = window.open('', '_blank', 'width=420,height=720');
  if (!win) {
    mostrarAviso('El navegador bloqueó la ventana de impresión. Permite ventanas emergentes.', 'warning');
    return;
  }
  win.document.open();
  win.document.write(`<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>${esc(titulo)}</title><style>
    body { font-family: system-ui, -apple-system, sans-serif; color: #0f172a; padding: 20px; max-width: 360px; margin: 0 auto; font-size: 12px; }
    h1 { font-size: 16px; margin: 0 0 4px; text-align: center; }
    .sub { text-align: center; color: #475569; font-size: 11px; margin-bottom: 14px; }
    .box { border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px; margin-bottom: 12px; }
    .row { display: flex; justify-content: space-between; margin: 4px 0; }
    .bold { font-weight: 800; }
    .hr { border-top: 1px dashed #94a3b8; margin: 8px 0; }
    .firma { margin-top: 28px; border-top: 1px solid #0f172a; text-align: center; padding-top: 4px; font-size: 11px; }
    @media print { body { padding: 8px; } }
  </style></head><body>${cuerpoHtml}</body></html>`);
  win.document.close();
  setTimeout(() => {
    try { win.focus(); win.print(); } catch { /* silencioso */ }
  }, 250);
};

const normalizarCierreRemoto = (j) => {
  const det = j?.desglose_metodos || {};
  return {
    id: j.id,
    folio: det.folio || `CAJA-${safeString(j.fecha).replace(/-/g, '')}`,
    fecha: j.fecha,
    abiertaEn: j.abierta_en,
    cerradaEn: j.cerrada_en,
    fondoApertura: safeNum(j.monto_inicial),
    entradasEfectivo: safeNum(det.entradasEfectivo ?? j.total_ingresos),
    salidasEfectivo: safeNum(det.salidasEfectivo ?? j.total_retiros),
    esperadoEfectivo: safeNum(det.esperadoEfectivo ?? j.saldo_esperado),
    esperadoGeneral: safeNum(det.esperadoGeneral ?? j.saldo_esperado),
    contadoEfectivo: safeNum(det.contadoEfectivo ?? j.saldo_contado),
    contadoTarjeta: safeNum(det.contadoTarjeta),
    contadoTransferencia: safeNum(det.contadoTransferencia),
    efectivoContado: safeNum(j.saldo_contado),
    diferencia: safeNum(j.diferencia),
    cobrosTarjeta: safeNum(det.cobrosTarjeta),
    cobrosTransferencia: safeNum(det.cobrosTransferencia),
    retirosParciales: Array.isArray(det.retirosParciales) ? det.retirosParciales : [],
    nota: safeString(j.observaciones),
  };
};

const fechaLocalPagoISO = (valor) => {
  const txt = safeString(valor).trim();
  if (!txt) return '';
  if (!txt.includes('T')) return txt.slice(0, 10);
  const d = new Date(txt);
  if (Number.isNaN(d.getTime())) return txt.slice(0, 10);
  try {
    return fechaLocalEcuadorISO(d);
  } catch {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
};

export default function Caja({ pedidos = [], confirmar }) {
  const hoy = hoyISO();
  const [turno, setTurno] = useState(null);
  const [cierres, setCierres] = useState([]);
  const [pagosLocales, setPagosLocales] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [procesando, setProcesando] = useState(false);

  const [fondoInicialInput, setFondoInicialInput] = useState('0');
  const [modalMovimiento, setModalMovimiento] = useState(false);
  const [modalRetiroParcial, setModalRetiroParcial] = useState(false);
  const [modalCierre, setModalCierre] = useState(false);

  const [tipoMov, setTipoMov] = useState('SALIDA');
  const [montoMov, setMontoMov] = useState('');
  const [motivoMov, setMotivoMov] = useState('');

  const [montoRetiro, setMontoRetiro] = useState('');
  const [entregaARetiro, setEntregaARetiro] = useState('');
  const [motivoRetiro, setMotivoRetiro] = useState('');

  const [contadoEfectivo, setContadoEfectivo] = useState('');
  const [contadoTarjeta, setContadoTarjeta] = useState('0');
  const [contadoTransferencia, setContadoTransferencia] = useState('0');
  const [notaCierre, setNotaCierre] = useState('');

  const [filtroCierreEstado, setFiltroCierreEstado] = useState('todos');

  useEffect(() => {
    let activo = true;
    Promise.all([
      localDb.meta.get(KEY_TURNO),
      localDb.meta.get(KEY_CIERRES),
      localDb.payments.toArray(),
      obtenerJornadaAbierta().catch(() => null),
      listarJornadasCaja(40).catch(() => []),
    ])
      .then(async ([metaTurno, metaCierres, pagos, remotoAbierta, remotasJornadas]) => {
        if (!activo) return;
        const turnoLocal = metaTurno?.value || null;
        const cierresLocales = Array.isArray(metaCierres?.value) ? metaCierres.value : [];

        if (remotoAbierta?.jornada) {
          const j = remotoAbierta.jornada;
          const turnoSinc = turnoLocal?.remoteId === j.id
            ? turnoLocal
            : {
                id: turnoLocal?.id || j.id,
                remoteId: j.id,
                folio: `CAJA-${safeString(j.fecha).replace(/-/g, '')}`,
                fecha: j.fecha,
                abiertaEn: j.abierta_en,
                fondoApertura: safeNum(j.monto_inicial),
                movimientos: turnoLocal?.fecha === j.fecha ? (turnoLocal.movimientos || []) : [],
                retirosParciales: turnoLocal?.fecha === j.fecha ? (turnoLocal.retirosParciales || []) : [],
              };
          setTurno(turnoSinc);
          await localDb.meta.put({ key: KEY_TURNO, value: turnoSinc, updatedAt: nowIso() });
        } else {
          setTurno(turnoLocal);
        }

        const cerradasRemotas = (Array.isArray(remotasJornadas) ? remotasJornadas : [])
          .filter((x) => x.estado === 'cerrada')
          .map(normalizarCierreRemoto);

        if (cerradasRemotas.length > 0) {
          setCierres(cerradasRemotas);
          await localDb.meta.put({ key: KEY_CIERRES, value: cerradasRemotas, updatedAt: nowIso() });
        } else {
          setCierres(cierresLocales);
        }

        setPagosLocales(Array.isArray(pagos) ? pagos : []);
      })
      .catch((e) => {
        console.warn('Error cargando caja:', e);
      })
      .finally(() => {
        if (activo) setCargando(false);
      });
    return () => {
      activo = false;
    };
  }, []);

  const guardarTurno = async (nuevoTurno) => {
    setTurno(nuevoTurno);
    await localDb.meta.put({ key: KEY_TURNO, value: nuevoTurno, updatedAt: nowIso() });
  };

  const abrirCaja = async (e) => {
    e.preventDefault();
    if (procesando) return;
    setProcesando(true);
    try {
      const fondo = Math.max(0, safeNum(fondoInicialInput));
      let remoteId = null;
      try {
        const res = await abrirCajaRemota({ fecha: hoy, montoInicial: fondo });
        if (res?.ok && res?.jornada?.id) {
          remoteId = res.jornada.id;
        } else if (typeof res === 'string' && res.trim()) {
          remoteId = res.trim();
        } else if (res?.codigo === 'CAJA_PENDIENTE' && res?.jornada) {
          mostrarAviso(`Ya existe una caja abierta del ${res.jornada.fecha} en la nube.`, 'warning');
          return;
        }
      } catch {
        // Continúa en modo offline si no hay conexión
      }

      const nuevo = {
        id: remoteId || createUuid(),
        remoteId,
        folio: `CAJA-${hoy.replace(/-/g, '')}`,
        fecha: hoy,
        abiertaEn: nowIso(),
        fondoApertura: fondo,
        movimientos: [],
        retirosParciales: [],
      };
      await guardarTurno(nuevo);
      setFondoInicialInput('0');
      mostrarAviso(`Caja abierta con fondo de $${fondo.toFixed(2)}.`, 'success');
    } finally {
      setProcesando(false);
    }
  };

  const agregarMovimiento = async (e) => {
    e.preventDefault();
    if (!turno || procesando) return;
    const monto = safeNum(montoMov);
    if (monto <= 0) return mostrarAviso('Ingresa un monto mayor a 0.', 'warning');
    const motivo = safeString(motivoMov).trim();
    if (!motivo) return mostrarAviso('Escribe el concepto o motivo.', 'warning');

    setProcesando(true);
    try {
      if (turno.remoteId) {
        try {
          await registrarMovimientoCajaRemoto({
            jornadaId: turno.remoteId,
            tipo: tipoMov === 'ENTRADA' ? 'ingreso' : 'retiro',
            metodoPago: 'efectivo',
            concepto: motivo,
            monto,
          });
        } catch {
          // Respaldo offline guardado localmente
        }
      }

      const nuevoMov = {
        id: createUuid(),
        tipo: tipoMov,
        monto,
        motivo,
        hora: new Date().toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit' }),
        fecha: hoy,
      };
      await guardarTurno({
        ...turno,
        movimientos: [nuevoMov, ...(turno.movimientos || [])],
      });
      setMontoMov('');
      setMotivoMov('');
      setModalMovimiento(false);
      mostrarAviso(`${tipoMov === 'ENTRADA' ? 'Entrada' : 'Retiro'} registrado por $${monto.toFixed(2)}.`, 'success');
    } finally {
      setProcesando(false);
    }
  };

  const registrarRetiroParcial = async (e) => {
    e.preventDefault();
    if (!turno || procesando) return;
    const monto = safeNum(montoRetiro);
    const entregaA = safeString(entregaARetiro).trim();
    const motivo = safeString(motivoRetiro).trim() || 'Resguardo de efectivo';
    if (monto <= 0) return mostrarAviso('Ingresa el monto a retirar.', 'warning');
    if (!entregaA) return mostrarAviso('Indica a quién se entrega el retiro.', 'warning');

    setProcesando(true);
    try {
      if (turno.remoteId) {
        try {
          await registrarMovimientoCajaRemoto({
            jornadaId: turno.remoteId,
            tipo: 'retiro_parcial',
            metodoPago: 'efectivo',
            concepto: `${entregaA} — ${motivo}`,
            monto,
          });
        } catch {
          // Respaldo offline
        }
      }

      const retiro = {
        id: createUuid(),
        folio: `${turno.folio || 'CAJA'}-R${(turno.retirosParciales?.length || 0) + 1}`,
        monto,
        entregaA,
        motivo,
        hora: new Date().toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit' }),
        fecha: hoy,
      };
      await guardarTurno({
        ...turno,
        retirosParciales: [retiro, ...(turno.retirosParciales || [])],
      });
      setMontoRetiro('');
      setEntregaARetiro('');
      setMotivoRetiro('');
      setModalRetiroParcial(false);
      mostrarAviso(`Retiro parcial registrado por $${monto.toFixed(2)}.`, 'success');
    } finally {
      setProcesando(false);
    }
  };

  const resumen = useMemo(() => {
    const fechaCorte = turno?.fecha || hoy;
    const mapaPedidos = new Map(
      (pedidos || []).map((p) => [safeString(p?.pedido_id || p?.id), p])
    );

    const pagosDelDia = pagosLocales.filter((p) => {
      const f = fechaLocalPagoISO(p?.createdAt || p?.fecha);
      return f === fechaCorte;
    });

    let cobrosEfectivo = 0;
    let cobrosTarjeta = 0;
    let cobrosTransferencia = 0;
    let reembolsosEfectivo = 0;
    let reembolsosTarjeta = 0;
    let reembolsosTransferencia = 0;

    const detallePagos = [];
    for (const p of pagosDelDia) {
      const monto = safeNum(p?.monto);
      const metodo = safeString(p?.metodo || 'Efectivo');
      const mLow = metodo.toLowerCase();
      const esEfectivo = mLow.includes('efectivo');
      const esTarjeta = mLow.includes('tarjeta');
      const esReembolso = safeString(p?.tipo).toUpperCase() === 'REEMBOLSO' || monto < 0;
      const absMonto = Math.abs(monto);

      if (esReembolso) {
        if (esEfectivo) reembolsosEfectivo += absMonto;
        else if (esTarjeta) reembolsosTarjeta += absMonto;
        else reembolsosTransferencia += absMonto;
      } else if (esEfectivo) {
        cobrosEfectivo += absMonto;
      } else if (esTarjeta) {
        cobrosTarjeta += absMonto;
      } else {
        cobrosTransferencia += absMonto;
      }

      const pedidoRel = mapaPedidos.get(safeString(p?.saleId));
      detallePagos.push({
        id: p.id,
        paciente: safeString(pedidoRel?.nombre) || 'Cliente',
        metodo,
        monto: absMonto,
        esReembolso,
        hora: p?.createdAt ? new Date(p.createdAt).toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit' }) : '',
      });
    }

    const movsManuales = turno?.movimientos || [];
    const entradasManuales = movsManuales
      .filter((m) => m.tipo === 'ENTRADA')
      .reduce((acc, m) => acc + safeNum(m.monto), 0);
    const salidasManuales = movsManuales
      .filter((m) => m.tipo === 'SALIDA')
      .reduce((acc, m) => acc + safeNum(m.monto), 0);

    const retirosParcialesTotal = (turno?.retirosParciales || [])
      .reduce((acc, r) => acc + safeNum(r.monto), 0);

    const netoTarjeta = Math.max(0, cobrosTarjeta - reembolsosTarjeta);
    const netoTransferencia = Math.max(0, cobrosTransferencia - reembolsosTransferencia);
    const reembolsosOtros = reembolsosTarjeta + reembolsosTransferencia;

    const fondo = safeNum(turno?.fondoApertura);
    const totalEntradasEfectivo = cobrosEfectivo + entradasManuales;
    const totalSalidasEfectivo = reembolsosEfectivo + salidasManuales;
    const debeHaberEfectivo = fondo + totalEntradasEfectivo - totalSalidasEfectivo;
    const enCajonTrasRetiros = Math.max(0, debeHaberEfectivo - retirosParcialesTotal);
    const totalSistemaGeneral = debeHaberEfectivo + netoTarjeta + netoTransferencia;

    return {
      fondo,
      cobrosEfectivo,
      cobrosTarjeta: netoTarjeta,
      cobrosTransferencia: netoTransferencia,
      cobrosOtros: netoTarjeta + netoTransferencia,
      reembolsosEfectivo,
      reembolsosOtros,
      entradasManuales,
      salidasManuales,
      retirosParcialesTotal,
      totalEntradasEfectivo,
      totalSalidasEfectivo,
      debeHaberEfectivo,
      enCajonTrasRetiros,
      totalSistemaGeneral,
      detallePagos,
    };
  }, [turno, pagosLocales, pedidos, hoy]);

  const abrirModalCierre = () => {
    setContadoEfectivo(resumen.debeHaberEfectivo.toFixed(2));
    setContadoTarjeta(resumen.cobrosTarjeta.toFixed(2));
    setContadoTransferencia(resumen.cobrosTransferencia.toFixed(2));
    setNotaCierre('');
    setModalCierre(true);
  };

  const totalContadoCierre = safeNum(contadoEfectivo) + safeNum(contadoTarjeta) + safeNum(contadoTransferencia);
  const diferenciaCierre = Number((totalContadoCierre - resumen.totalSistemaGeneral).toFixed(2));

  const confirmarCierreCaja = async (e) => {
    e.preventDefault();
    if (!turno || procesando) return;
    if (Math.abs(diferenciaCierre) > 0.009 && !safeString(notaCierre).trim()) {
      return mostrarAviso('Como hay una diferencia en el arqueo, explica brevemente el motivo.', 'warning');
    }
    const ok = typeof confirmar === 'function'
      ? await confirmar(`¿Cerrar la caja ${turno.folio || ''}? Total contado: $${totalContadoCierre.toFixed(2)}.`)
      : true;
    if (!ok) return;

    setProcesando(true);
    try {
      const registroCierre = {
        id: turno.id,
        folio: turno.folio || `CAJA-${turno.fecha}`,
        fecha: turno.fecha,
        abiertaEn: turno.abiertaEn,
        cerradaEn: nowIso(),
        fondoApertura: resumen.fondo,
        entradasEfectivo: resumen.totalEntradasEfectivo,
        salidasEfectivo: resumen.totalSalidasEfectivo,
        esperadoEfectivo: resumen.debeHaberEfectivo,
        esperadoGeneral: resumen.totalSistemaGeneral,
        contadoEfectivo: safeNum(contadoEfectivo),
        contadoTarjeta: safeNum(contadoTarjeta),
        contadoTransferencia: safeNum(contadoTransferencia),
        efectivoContado: totalContadoCierre,
        diferencia: diferenciaCierre,
        cobrosTarjeta: resumen.cobrosTarjeta,
        cobrosTransferencia: resumen.cobrosTransferencia,
        retirosParciales: turno.retirosParciales || [],
        nota: safeString(notaCierre).trim(),
      };

      if (turno.remoteId) {
        try {
          await cerrarCajaRemota({
            jornadaId: turno.remoteId,
            saldoContado: totalContadoCierre,
            desgloseMetodos: registroCierre,
            observaciones: registroCierre.nota || null,
          });
        } catch {
          // Respaldo local garantizado
        }
      }

      const nuevosCierres = [registroCierre, ...cierres].slice(0, 40);
      setCierres(nuevosCierres);
      await localDb.meta.put({ key: KEY_CIERRES, value: nuevosCierres, updatedAt: nowIso() });
      await localDb.meta.delete(KEY_TURNO);
      setTurno(null);
      setModalCierre(false);
      mostrarAviso('Corte de caja guardado y sincronizado.', 'success');
    } finally {
      setProcesando(false);
    }
  };

  const imprimirRetiroParcial = (retiro) => {
    imprimirHtml(`Retiro Parcial ${retiro.folio}`, `
      <h1>VER+ ÓPTICA</h1>
      <div class="sub">COMPROBANTE DE RETIRO PARCIAL<br/>${esc(retiro.folio)}</div>
      <div class="box">
        <div class="row"><span>Monto retirado:</span><span class="bold">$${safeNum(retiro.monto).toFixed(2)}</span></div>
        <div class="row"><span>Fecha / Hora:</span><span>${esc(retiro.fecha)} ${esc(retiro.hora)}</span></div>
        <div class="row"><span>Se entrega a:</span><span class="bold">${esc(retiro.entregaA)}</span></div>
        <div class="row"><span>Motivo:</span><span>${esc(retiro.motivo)}</span></div>
      </div>
      <p style="font-size:11px;color:#475569;">Resguardo momentáneo: este dinero sigue contando en el cierre de la caja.</p>
      <div class="firma">Entrega / Recibe (Nombre y firma)</div>
    `);
  };

  const imprimirCorteCaja = (cierre) => {
    imprimirHtml(`Corte de Caja ${cierre.folio || cierre.fecha}`, `
      <h1>VER+ ÓPTICA</h1>
      <div class="sub">CORTE DE CAJA<br/>${esc(cierre.folio || cierre.fecha)}</div>
      <div class="box">
        <div class="row"><span>Fecha:</span><span>${esc(cierre.fecha)}</span></div>
        <div class="row"><span>Fondo apertura:</span><span>$${safeNum(cierre.fondoApertura).toFixed(2)}</span></div>
        <div class="row"><span>Entradas efectivo:</span><span>+$${safeNum(cierre.entradasEfectivo).toFixed(2)}</span></div>
        <div class="row"><span>Salidas efectivo:</span><span>-$${safeNum(cierre.salidasEfectivo).toFixed(2)}</span></div>
        <div class="hr"></div>
        <div class="row bold"><span>Esperado efectivo:</span><span>$${safeNum(cierre.esperadoEfectivo).toFixed(2)}</span></div>
        <div class="row"><span>Tarjeta (sistema):</span><span>$${safeNum(cierre.cobrosTarjeta).toFixed(2)}</span></div>
        <div class="row"><span>Transferencia (sistema):</span><span>$${safeNum(cierre.cobrosTransferencia).toFixed(2)}</span></div>
        <div class="hr"></div>
        <div class="row bold"><span>Total contado:</span><span>$${safeNum(cierre.efectivoContado).toFixed(2)}</span></div>
        <div class="row bold"><span>Diferencia:</span><span>${safeNum(cierre.diferencia) >= 0 ? '+' : ''}$${safeNum(cierre.diferencia).toFixed(2)}</span></div>
      </div>
      ${cierre.nota ? `<div class="box"><strong>Nota:</strong> ${esc(cierre.nota)}</div>` : ''}
      <div class="firma">Responsable de caja</div>
    `);
  };

  const cierresFiltrados = useMemo(() => {
    if (filtroCierreEstado === 'con_diferencia') return cierres.filter((c) => Math.abs(safeNum(c.diferencia)) > 0.009);
    if (filtroCierreEstado === 'cuadrados') return cierres.filter((c) => Math.abs(safeNum(c.diferencia)) <= 0.009);
    return cierres;
  }, [cierres, filtroCierreEstado]);

  if (cargando) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm font-bold text-slate-500">
        Cargando movimientos de caja…
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 sm:p-6 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="text-xl sm:text-2xl font-black text-slate-900"><IconoCaja className="w-5 h-5 text-teal-700 inline-block mr-1.5 -mt-0.5" />Caja Diaria</h2>
            <span className={`px-2.5 py-0.5 rounded-full text-xs font-black border ${turno ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-slate-100 text-slate-600 border-slate-200'}`}>
              {turno ? `Abierta • ${turno.folio || turno.fecha}` : 'Cerrada'}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 font-medium mt-0.5">
            Control de efectivo, retiros parciales con resguardo y corte de caja sincronizado en la nube.
          </p>
        </div>

        {turno && (
          <div className="flex flex-wrap gap-2 w-full lg:w-auto">
            <button
              type="button"
              onClick={() => setModalMovimiento(true)}
              className="flex-1 lg:flex-initial px-4 py-2.5 rounded-xl bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 font-bold text-xs sm:text-sm shadow-2xs"
            >
              ⇄ Entrada o retiro
            </button>
            <button
              type="button"
              onClick={() => setModalRetiroParcial(true)}
              className="flex-1 lg:flex-initial px-4 py-2.5 rounded-xl bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 font-bold text-xs sm:text-sm shadow-2xs"
            >
              💼 Retiro parcial
            </button>
            <button
              type="button"
              onClick={abrirModalCierre}
              className="flex-1 lg:flex-initial px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs sm:text-sm shadow-sm"
            >
              🔒 Cerrar caja
            </button>
          </div>
        )}
      </div>

      {!turno ? (
        <form onSubmit={abrirCaja} className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 sm:p-6 max-w-lg space-y-4">
          <h3 className="font-black text-slate-900 text-base">Abrir turno de caja ({hoy})</h3>
          <div>
            <label htmlFor="fondo-apertura" className="block text-xs font-bold text-slate-700 mb-1">
              Fondo inicial en efectivo ($)
            </label>
            <input
              id="fondo-apertura"
              type="number"
              step="0.01"
              min="0"
              value={fondoInicialInput}
              onChange={(e) => setFondoInicialInput(e.target.value)}
              className="w-full p-3 border border-slate-300 rounded-xl bg-slate-50 focus:bg-white outline-none focus:ring-2 focus:ring-teal-500 font-bold text-slate-900 tabular-nums"
              required
            />
          </div>
          <button type="submit" className="w-full py-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-black text-sm shadow-sm">
            🔓 Abrir Caja
          </button>
        </form>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-4 sm:p-5">
              <p className="text-xs font-bold text-emerald-900 uppercase">Debe haber en efectivo</p>
              <p className="text-2xl sm:text-3xl font-black text-slate-900 mt-1 tabular-nums">${resumen.debeHaberEfectivo.toFixed(2)}</p>
              <p className="text-[11px] text-emerald-800 font-semibold mt-1">
                {resumen.retirosParcialesTotal > 0
                  ? `En cajón: $${resumen.enCajonTrasRetiros.toFixed(2)} + $${resumen.retirosParcialesTotal.toFixed(2)} en retiros`
                  : 'Fondo + entradas - salidas'}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
              <p className="text-xs font-bold text-slate-500 uppercase">Fondo de apertura</p>
              <p className="text-2xl font-black text-slate-900 mt-1 tabular-nums">${resumen.fondo.toFixed(2)}</p>
              <p className="text-[11px] text-slate-500 mt-1">Base inicial del turno</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
              <p className="text-xs font-bold text-emerald-700 uppercase">Entradas efectivo</p>
              <p className="text-2xl font-black text-emerald-700 mt-1 tabular-nums">+${resumen.totalEntradasEfectivo.toFixed(2)}</p>
              <p className="text-[11px] text-slate-500 mt-1">Tarjeta/Transf.: +${resumen.cobrosOtros.toFixed(2)}</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
              <p className="text-xs font-bold text-rose-700 uppercase">Salidas efectivo</p>
              <p className="text-2xl font-black text-rose-700 mt-1 tabular-nums">-${resumen.totalSalidasEfectivo.toFixed(2)}</p>
              <p className="text-[11px] text-slate-500 mt-1">Retiros y devoluciones</p>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5">
            <p className="text-xs font-extrabold uppercase tracking-wider text-slate-400 mb-3">Resumen del día (efectivo del corte)</p>
            <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
              <div className="flex flex-wrap items-center gap-3 sm:gap-5 tabular-nums">
                <div><span className="text-[11px] text-slate-500 block">Fondo</span><strong className="text-slate-900">${resumen.fondo.toFixed(2)}</strong></div>
                <span className="text-slate-400 font-black">+</span>
                <div><span className="text-[11px] text-slate-500 block">Entradas</span><strong className="text-emerald-700">${resumen.totalEntradasEfectivo.toFixed(2)}</strong></div>
                <span className="text-slate-400 font-black">−</span>
                <div><span className="text-[11px] text-slate-500 block">Salidas</span><strong className="text-rose-700">${resumen.totalSalidasEfectivo.toFixed(2)}</strong></div>
                <span className="text-slate-400 font-black">=</span>
              </div>
              <div className="text-right tabular-nums">
                <span className="text-[11px] text-slate-500 block">Dinero del corte</span>
                <strong className="text-xl font-black text-slate-900">${resumen.debeHaberEfectivo.toFixed(2)}</strong>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <div className="flex justify-between items-center">
                <h3 className="font-black text-slate-900 text-base">Entradas</h3>
                <span className="font-black text-emerald-700 tabular-nums">+${(resumen.totalEntradasEfectivo + resumen.cobrosOtros).toFixed(2)}</span>
              </div>
              <div className="divide-y divide-slate-100">
                {(turno.movimientos || []).filter((m) => m.tipo === 'ENTRADA').map((m) => (
                  <div key={m.id} className="py-2.5 flex justify-between items-center text-xs">
                    <div>
                      <p className="font-bold text-slate-900">{m.motivo}</p>
                      <p className="text-slate-500">{m.hora} • Entrada manual</p>
                    </div>
                    <span className="font-black text-emerald-700 tabular-nums">+${safeNum(m.monto).toFixed(2)}</span>
                  </div>
                ))}
                {resumen.detallePagos.filter((p) => !p.esReembolso).map((p) => (
                  <div key={p.id} className="py-2.5 flex justify-between items-center text-xs">
                    <div>
                      <p className="font-bold text-slate-900">{p.paciente}</p>
                      <p className="text-slate-500">{p.hora ? `${p.hora} • ` : ''}{p.metodo}</p>
                    </div>
                    <span className="font-black text-emerald-700 tabular-nums">+${p.monto.toFixed(2)}</span>
                  </div>
                ))}
                {(turno.movimientos || []).filter((m) => m.tipo === 'ENTRADA').length === 0 && resumen.detallePagos.filter((p) => !p.esReembolso).length === 0 && (
                  <p className="text-xs text-slate-500 py-4 text-center">Sin entradas registradas hoy.</p>
                )}
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <div className="flex justify-between items-center">
                <h3 className="font-black text-slate-900 text-base">Salidas</h3>
                <span className="font-black text-rose-700 tabular-nums">-${resumen.totalSalidasEfectivo.toFixed(2)}</span>
              </div>
              <div className="divide-y divide-slate-100">
                {(turno.movimientos || []).filter((m) => m.tipo === 'SALIDA').map((m) => (
                  <div key={m.id} className="py-2.5 flex justify-between items-center text-xs">
                    <div>
                      <p className="font-bold text-slate-900">{m.motivo}</p>
                      <p className="text-slate-500">{m.hora} • Salida manual</p>
                    </div>
                    <span className="font-black text-rose-700 tabular-nums">-${safeNum(m.monto).toFixed(2)}</span>
                  </div>
                ))}
                {resumen.detallePagos.filter((p) => p.esReembolso).map((p) => (
                  <div key={p.id} className="py-2.5 flex justify-between items-center text-xs">
                    <div>
                      <p className="font-bold text-slate-900">Reembolso • {p.paciente}</p>
                      <p className="text-slate-500">{p.hora ? `${p.hora} • ` : ''}{p.metodo}</p>
                    </div>
                    <span className="font-black text-rose-700 tabular-nums">-${p.monto.toFixed(2)}</span>
                  </div>
                ))}
                {(turno.movimientos || []).filter((m) => m.tipo === 'SALIDA').length === 0 && resumen.detallePagos.filter((p) => p.esReembolso).length === 0 && (
                  <p className="text-xs text-slate-500 py-4 text-center">Sin salidas registradas hoy.</p>
                )}
              </div>
            </div>
          </div>

          {(turno.retirosParciales || []).length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <div className="flex justify-between items-center">
                <div>
                  <h3 className="font-black text-slate-900 text-base">Retiros parciales (no mueven el dinero del corte)</h3>
                  <p className="text-xs text-slate-500">Efectivo apartado del cajón. Al cerrar la caja se cuenta junto con el cajón.</p>
                </div>
                <span className="font-black text-slate-900 tabular-nums">${resumen.retirosParcialesTotal.toFixed(2)}</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 uppercase">
                      <th className="py-2 pr-3">Folio</th>
                      <th className="py-2 pr-3">Se entrega a / Motivo</th>
                      <th className="py-2 pr-3">Monto</th>
                      <th className="py-2 pr-3">Hora</th>
                      <th className="py-2 text-right">Comprobante</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {turno.retirosParciales.map((r) => (
                      <tr key={r.id}>
                        <td className="py-2 pr-3 font-bold text-slate-900">{r.folio}</td>
                        <td className="py-2 pr-3 text-slate-700"><strong>{r.entregaA}</strong> — {r.motivo}</td>
                        <td className="py-2 pr-3 font-black text-slate-900 tabular-nums">${safeNum(r.monto).toFixed(2)}</td>
                        <td className="py-2 pr-3 text-slate-500">{r.hora}</td>
                        <td className="py-2 text-right">
                          <button
                            type="button"
                            onClick={() => imprimirRetiroParcial(r)}
                            className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold inline-flex items-center gap-1"
                          >
                            <IconoImprimir className="w-3.5 h-3.5" />
                            <span>Imprimir</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {cierres.length > 0 && (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
            <div>
              <h3 className="font-black text-slate-900 text-base">Cortes de caja</h3>
              <p className="text-xs text-slate-500">Lo contado contra lo que registró el sistema en cada cierre.</p>
            </div>
            <select
              aria-label="Filtrar cortes de caja"
              value={filtroCierreEstado}
              onChange={(e) => setFiltroCierreEstado(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-700"
            >
              <option value="todos">Todos los cortes</option>
              <option value="cuadrados">Cuadrados</option>
              <option value="con_diferencia">Con diferencia</option>
            </select>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 uppercase">
                  <th className="py-2 pr-3">Folio / Fecha</th>
                  <th className="py-2 pr-3">Fondo</th>
                  <th className="py-2 pr-3">Esperado</th>
                  <th className="py-2 pr-3">Contado</th>
                  <th className="py-2 pr-3">Diferencia</th>
                  <th className="py-2 pr-3">Nota</th>
                  <th className="py-2 text-right">Corte</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {cierresFiltrados.map((c) => (
                  <tr key={c.id}>
                    <td className="py-2.5 pr-3 font-bold text-slate-900">{c.folio || c.fecha} <span className="block text-[10px] font-normal text-slate-500">{c.fecha}</span></td>
                    <td className="py-2.5 pr-3">${safeNum(c.fondoApertura).toFixed(2)}</td>
                    <td className="py-2.5 pr-3">${safeNum(c.esperadoGeneral ?? c.esperadoEfectivo).toFixed(2)}</td>
                    <td className="py-2.5 pr-3 font-bold">${safeNum(c.efectivoContado).toFixed(2)}</td>
                    <td className={`py-2.5 pr-3 font-black ${Math.abs(safeNum(c.diferencia)) <= 0.009 ? 'text-emerald-700' : 'text-amber-700'}`}>
                      {safeNum(c.diferencia) >= 0 ? '+' : ''}${safeNum(c.diferencia).toFixed(2)}
                    </td>
                    <td className="py-2.5 pr-3 text-slate-600">{c.nota || '—'}</td>
                    <td className="py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => imprimirCorteCaja(c)}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold inline-flex items-center gap-1"
                      >
                        <IconoImprimir className="w-3.5 h-3.5" />
                        <span>Imprimir</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {modalMovimiento && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center z-50 p-4" onClick={(e) => e.target === e.currentTarget && setModalMovimiento(false)}>
          <form onSubmit={agregarMovimiento} className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md p-6 space-y-4">
            <h3 className="font-black text-slate-900 text-lg">Entrada o retiro de efectivo</h3>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setTipoMov('SALIDA')} className={`py-2.5 rounded-xl text-xs font-black border ${tipoMov === 'SALIDA' ? 'bg-slate-900 text-white border-slate-900' : 'bg-slate-50 text-slate-700 border-slate-200'}`}>
                Retiro
              </button>
              <button type="button" onClick={() => setTipoMov('ENTRADA')} className={`py-2.5 rounded-xl text-xs font-black border ${tipoMov === 'ENTRADA' ? 'bg-slate-900 text-white border-slate-900' : 'bg-slate-50 text-slate-700 border-slate-200'}`}>
                Entrada
              </button>
            </div>
            <div>
              <label htmlFor="mov-concepto" className="block text-xs font-bold text-slate-700 mb-1">Concepto</label>
              <input id="mov-concepto" type="text" value={motivoMov} onChange={(e) => setMotivoMov(e.target.value)} placeholder="Ej. Pago a proveedor, compra de papelería…" className="w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 text-sm text-slate-900" required />
            </div>
            <div>
              <label htmlFor="mov-monto" className="block text-xs font-bold text-slate-700 mb-1">Monto ($)</label>
              <input id="mov-monto" type="number" step="0.01" min="0.01" value={montoMov} onChange={(e) => setMontoMov(e.target.value)} placeholder="0.00" className="w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 font-bold text-slate-900 tabular-nums" required />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setModalMovimiento(false)} className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700">Cancelar</button>
              <button type="submit" className="px-5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold">{tipoMov === 'ENTRADA' ? 'Registrar entrada' : 'Registrar retiro'}</button>
            </div>
          </form>
        </div>
      )}

      {modalRetiroParcial && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center z-50 p-4" onClick={(e) => e.target === e.currentTarget && setModalRetiroParcial(false)}>
          <form onSubmit={registrarRetiroParcial} className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md p-6 space-y-4">
            <h3 className="font-black text-slate-900 text-lg">Retiro parcial (resguardo)</h3>
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3">
              <p className="text-xs font-bold text-emerald-900">Queda en el cajón: <span className="tabular-nums font-black">${resumen.enCajonTrasRetiros.toFixed(2)}</span></p>
              <p className="text-[11px] text-emerald-800 mt-0.5">Al cerrar la caja se cuenta junto con lo que quedó en el cajón.</p>
            </div>
            <div>
              <label htmlFor="retiro-monto" className="block text-xs font-bold text-slate-700 mb-1">Monto a retirar ($)</label>
              <input id="retiro-monto" type="number" step="0.01" min="0.01" value={montoRetiro} onChange={(e) => setMontoRetiro(e.target.value)} placeholder="0.00" className="w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 font-bold text-slate-900 tabular-nums" required />
            </div>
            <div>
              <label htmlFor="retiro-entrega" className="block text-xs font-bold text-slate-700 mb-1">Se entrega a</label>
              <input id="retiro-entrega" type="text" value={entregaARetiro} onChange={(e) => setEntregaARetiro(e.target.value)} placeholder="Ej. Administrador, depósito a banco, caja fuerte…" className="w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 text-sm text-slate-900" required />
            </div>
            <div>
              <label htmlFor="retiro-motivo" className="block text-xs font-bold text-slate-700 mb-1">Motivo</label>
              <input id="retiro-motivo" type="text" value={motivoRetiro} onChange={(e) => setMotivoRetiro(e.target.value)} placeholder="Ej. Exceso de efectivo en caja" className="w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 text-sm text-slate-900" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setModalRetiroParcial(false)} className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700">Cancelar</button>
              <button type="submit" className="px-5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold">Registrar retiro</button>
            </div>
          </form>
        </div>
      )}

      {modalCierre && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center z-50 p-4" onClick={(e) => e.target === e.currentTarget && setModalCierre(false)}>
          <form onSubmit={confirmarCierreCaja} className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg p-6 space-y-4">
            <div>
              <h3 className="font-black text-slate-900 text-lg">Cerrar caja</h3>
              <p className="text-xs text-slate-500">Confirma lo que hay antes de cerrar. {resumen.retirosParcialesTotal > 0 ? `Incluye $${resumen.retirosParcialesTotal.toFixed(2)} de retiros parciales en efectivo.` : ''}</p>
            </div>

            <div className={`rounded-xl p-4 border flex items-center justify-between ${Math.abs(diferenciaCierre) <= 0.009 ? 'bg-emerald-50 border-emerald-200' : 'bg-amber-50 border-amber-200'}`}>
              <div>
                <p className="text-xs font-bold text-slate-700">Contado en total</p>
                <p className="text-2xl font-black text-slate-900 tabular-nums">${totalContadoCierre.toFixed(2)}</p>
                <p className="text-[11px] text-slate-600 tabular-nums">El sistema registró ${resumen.totalSistemaGeneral.toFixed(2)}</p>
              </div>
              <span className={`px-3 py-1 rounded-full text-xs font-black ${Math.abs(diferenciaCierre) <= 0.009 ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-900'}`}>
                {Math.abs(diferenciaCierre) <= 0.009
                  ? '✓ Cuadra'
                  : diferenciaCierre > 0
                  ? `Sobran $${diferenciaCierre.toFixed(2)}`
                  : `Faltan $${Math.abs(diferenciaCierre).toFixed(2)}`}
              </span>
            </div>

            <div className="space-y-2.5 tabular-nums">
              <div className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50">
                <div>
                  <p className="text-xs font-bold text-slate-900">Efectivo</p>
                  <p className="text-[11px] text-slate-500">Sistema: ${resumen.debeHaberEfectivo.toFixed(2)}</p>
                </div>
                <input type="number" step="0.01" min="0" aria-label="Efectivo contado" value={contadoEfectivo} onChange={(e) => setContadoEfectivo(e.target.value)} className="w-32 p-2 border border-slate-300 rounded-lg bg-white text-right font-black text-slate-900" required />
              </div>
              <div className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50">
                <div>
                  <p className="text-xs font-bold text-slate-900">Tarjeta</p>
                  <p className="text-[11px] text-slate-500">Sistema: ${resumen.cobrosTarjeta.toFixed(2)}</p>
                </div>
                <input type="number" step="0.01" min="0" aria-label="Tarjeta contada" value={contadoTarjeta} onChange={(e) => setContadoTarjeta(e.target.value)} className="w-32 p-2 border border-slate-300 rounded-lg bg-white text-right font-black text-slate-900" required />
              </div>
              <div className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50">
                <div>
                  <p className="text-xs font-bold text-slate-900">Transferencia</p>
                  <p className="text-[11px] text-slate-500">Sistema: ${resumen.cobrosTransferencia.toFixed(2)}</p>
                </div>
                <input type="number" step="0.01" min="0" aria-label="Transferencia contada" value={contadoTransferencia} onChange={(e) => setContadoTransferencia(e.target.value)} className="w-32 p-2 border border-slate-300 rounded-lg bg-white text-right font-black text-slate-900" required />
              </div>
            </div>

            <div>
              <label htmlFor="nota-cierre-modal" className="block text-xs font-bold text-slate-700 mb-1">
                {Math.abs(diferenciaCierre) > 0.009 ? '¿Por qué no cuadra? (obligatorio)' : 'Nota del cierre (opcional)'}
              </label>
              <input
                id="nota-cierre-modal"
                type="text"
                value={notaCierre}
                onChange={(e) => setNotaCierre(e.target.value)}
                placeholder="Ej. Se dio mal un cambio o todo cuadrado"
                className="w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 text-sm text-slate-900"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setModalCierre(false)} className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700">Cancelar</button>
              <button type="submit" className="px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold">🔒 Cerrar caja</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}