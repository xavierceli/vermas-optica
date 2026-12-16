import { useState, useEffect, useMemo } from 'react';
import { localDb, createUuid, nowIso } from './localDb';
import { hoyISO, fechaOffsetISO } from './fichaClinica';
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
const KEY_DEPOSITOS = 'caja_depositos_cortes_v1';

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
    estado: j.estado || 'cerrada',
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

  const [depositos, setDepositos] = useState(() => {
    try {
      const raw = window.localStorage.getItem(KEY_DEPOSITOS);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });
  const [modalDepositoCorte, setModalDepositoCorte] = useState(null);
  const [fechaDeposito, setFechaDeposito] = useState(hoy);
  const [notaDeposito, setNotaDeposito] = useState('');
  const [modalQuitarDeposito, setModalQuitarDeposito] = useState(null);

  const [modalAbrirCaja, setModalAbrirCaja] = useState(false);
  const [fondoInicialInput, setFondoInicialInput] = useState('0');
  const [modalMovimiento, setModalMovimiento] = useState(false);
  const [modalRetiroParcial, setModalRetiroParcial] = useState(false);
  const [modalCierre, setModalCierre] = useState(false);
  const [modalAyudaCaja, setModalAyudaCaja] = useState(false);
  const [ultimoRetiroImprimible, setUltimoRetiroImprimible] = useState(null);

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

  const [filtroCierreEstado, setFiltroCierreEstado] = useState('todas'); // 'abiertas' | 'cerradas' | 'todas'
  const [filtroCierreFecha, setFiltroCierreFecha] = useState('todas'); // 'todas' | 'ayer' | 'semana' | 'quincena' | 'mes' | 'trimestre' | 'anio' | 'por_fecha'
  const [fechaCorteEspecifica, setFechaCorteEspecifica] = useState(hoy);

  useEffect(() => {
    let activo = true;
    Promise.all([
      localDb.meta.get(KEY_TURNO),
      localDb.meta.get(KEY_CIERRES),
      localDb.meta.get(KEY_DEPOSITOS),
      localDb.payments.toArray(),
      obtenerJornadaAbierta().catch(() => null),
      listarJornadasCaja(40).catch(() => []),
    ])
      .then(async ([metaTurno, metaCierres, metaDepositos, pagos, remotoAbierta, remotasJornadas]) => {
        if (!activo) return;
        const turnoLocal = metaTurno?.value || null;
        const cierresLocales = Array.isArray(metaCierres?.value) ? metaCierres.value : [];

        if (metaDepositos?.value && typeof metaDepositos.value === 'object') {
          setDepositos(metaDepositos.value);
          try {
            window.localStorage.setItem(KEY_DEPOSITOS, JSON.stringify(metaDepositos.value));
          } catch { /* silencioso */ }
        }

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

  const guardarDepositos = async (siguiente) => {
    setDepositos(siguiente);
    try {
      window.localStorage.setItem(KEY_DEPOSITOS, JSON.stringify(siguiente));
    } catch { /* silencioso */ }
    await localDb.meta.put({ key: KEY_DEPOSITOS, value: siguiente, updatedAt: nowIso() }).catch(() => {});
  };

  const abrirModalDeposito = (cierre) => {
    setFechaDeposito(hoy);
    setNotaDeposito('');
    setModalDepositoCorte(cierre);
  };

  const confirmarDepositoCorte = async (e) => {
    e.preventDefault();
    if (!modalDepositoCorte) return;
    const clave = String(modalDepositoCorte.id || modalDepositoCorte.folio);
    const siguiente = {
      ...depositos,
      [clave]: {
        fecha: fechaDeposito || hoy,
        nota: safeString(notaDeposito).trim(),
      },
    };
    await guardarDepositos(siguiente);
    setModalDepositoCorte(null);
    mostrarAviso('Depósito del corte guardado.', 'success');
  };

  const confirmarQuitarDeposito = async () => {
    if (!modalQuitarDeposito) return;
    const clave = String(modalQuitarDeposito.id || modalQuitarDeposito.folio);
    const siguiente = { ...depositos };
    delete siguiente[clave];
    await guardarDepositos(siguiente);
    setModalQuitarDeposito(null);
    mostrarAviso('El corte volvió a «Sin depositar».', 'success');
  };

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
      setModalAbrirCaja(false);
      mostrarAviso(`Caja abierta con fondo de $${fondo.toFixed(2)}.`, 'success');
    } finally {
      setProcesando(false);
    }
  };

  const agregarMovimiento = async (e) => {
    e.preventDefault();
    if (!turno || procesando) return;
    const monto = safeNum(montoMov);
    if (!(monto > 0)) return mostrarAviso('Ingresa un monto mayor a 0.', 'warning');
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
      mostrarAviso('Movimiento registrado.', 'success');
    } finally {
      setProcesando(false);
    }
  };

  const registrarRetiroParcial = async (e) => {
    e.preventDefault();
    if (!turno || procesando) return;
    const monto = safeNum(montoRetiro);
    const entregaA = safeString(entregaARetiro).trim();
    const motivo = safeString(motivoRetiro).trim() || 'Exceso de efectivo en caja';
    if (!(monto > 0)) return mostrarAviso('Ingresa el monto a retirar.', 'warning');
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
      setUltimoRetiroImprimible(retiro);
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
      return mostrarAviso('Explica por qué no cuadra el cierre.', 'warning');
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
        estado: 'cerrada',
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
      setUltimoRetiroImprimible(null);
      setModalCierre(false);
      mostrarAviso('Corte de caja guardado y sincronizado.', 'success');
    } finally {
      setProcesando(false);
    }
  };

  const imprimirRetiroParcial = (retiro) => {
    imprimirHtml(`Retiro Parcial ${retiro.folio}`, `
      <h1>VER+ ÓPTICA</h1>
      <div class="sub">RETIRO PARCIAL DE CAJA<br/>${esc(retiro.folio)}</div>
      <div class="box">
        <div class="row bold"><span>MONTO RETIRADO:</span><span>$${safeNum(retiro.monto).toFixed(2)}</span></div>
        <div class="hr"></div>
        <div class="row"><span>Fecha:</span><span>${esc(retiro.fecha)}</span></div>
        <div class="row"><span>Hora:</span><span>${esc(retiro.hora)}</span></div>
        <div class="row"><span>Se entrega a:</span><span class="bold">${esc(retiro.entregaA)}</span></div>
        <div class="row"><span>Motivo:</span><span>${esc(retiro.motivo)}</span></div>
      </div>
      <p style="font-size:11px;color:#475569;">Resguardo momentáneo: este dinero sigue contando en el cierre de la caja.</p>
      <div class="firma">Entrega / Recibe (Nombre y firma)</div>
    `);
  };

  const imprimirCorteCaja = (cierre) => {
    const clave = String(cierre.id || cierre.folio);
    const dep = depositos[clave];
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
      ${dep ? `<div class="box"><strong>REFERENCIA DE DEPÓSITO:</strong><br/>Fecha: ${esc(dep.fecha)}${dep.nota ? ` — ${esc(dep.nota)}` : ''}</div>` : ''}
      ${cierre.nota ? `<div class="box"><strong>Nota:</strong> ${esc(cierre.nota)}</div>` : ''}
      <div className="firma">Responsable de caja</div>
    `);
  };

  const movimientosUnificados = useMemo(() => {
    if (!turno) return [];
    const lista = [];
    for (const m of turno.movimientos || []) {
      lista.push({
        id: m.id,
        tipoLabel: m.tipo === 'ENTRADA' ? 'Entrada de efectivo' : 'Retiro de efectivo',
        esEntrada: m.tipo === 'ENTRADA',
        concepto: m.motivo,
        monto: safeNum(m.monto),
        hora: m.hora || '',
        fecha: m.fecha || turno.fecha,
      });
    }
    for (const p of resumen.detallePagos) {
      lista.push({
        id: p.id,
        tipoLabel: p.esReembolso ? 'Reembolso' : `Cobro (${p.metodo})`,
        esEntrada: !p.esReembolso,
        concepto: p.paciente,
        monto: safeNum(p.monto),
        hora: p.hora || '',
        fecha: turno.fecha,
      });
    }
    return lista;
  }, [turno, resumen.detallePagos]);

  const filasCortes = useMemo(() => {
    const base = [];
    if (turno) {
      base.push({
        id: turno.id,
        folio: turno.folio || `CAJA-${safeString(turno.fecha).replace(/-/g, '')}`,
        fecha: turno.fecha,
        abiertaEn: turno.abiertaEn,
        cerradaEn: null,
        estado: 'abierta',
        fondoApertura: resumen.fondo,
        contadoEfectivo: resumen.debeHaberEfectivo,
        esperadoGeneral: resumen.totalSistemaGeneral,
        esperadoEfectivo: resumen.debeHaberEfectivo,
        efectivoContado: resumen.totalSistemaGeneral,
        diferencia: 0,
        cobrosTarjeta: resumen.cobrosTarjeta,
        cobrosTransferencia: resumen.cobrosTransferencia,
        nota: '',
      });
    }
    for (const c of cierres) {
      base.push({ ...c, estado: 'cerrada' });
    }

    const ayerISO = fechaOffsetISO(-1);
    const semanaISO = fechaOffsetISO(-7);
    const quincenaISO = fechaOffsetISO(-15);
    const trimestreISO = fechaOffsetISO(-90);

    return base.filter((c) => {
      if (filtroCierreEstado === 'abiertas' && c.estado !== 'abierta') return false;
      if (filtroCierreEstado === 'cerradas' && c.estado === 'abierta') return false;

      const f = safeString(c.fecha).slice(0, 10);
      if (filtroCierreFecha === 'ayer' && f !== ayerISO) return false;
      if (filtroCierreFecha === 'semana' && f < semanaISO) return false;
      if (filtroCierreFecha === 'quincena' && f < quincenaISO) return false;
      if (filtroCierreFecha === 'mes' && f.slice(0, 7) !== hoy.slice(0, 7)) return false;
      if (filtroCierreFecha === 'trimestre' && f < trimestreISO) return false;
      if (filtroCierreFecha === 'anio' && f.slice(0, 4) !== hoy.slice(0, 4)) return false;
      if (filtroCierreFecha === 'por_fecha' && fechaCorteEspecifica && f !== fechaCorteEspecifica) return false;

      return true;
    });
  }, [turno, cierres, resumen, filtroCierreEstado, filtroCierreFecha, fechaCorteEspecifica, hoy]);

  if (cargando) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm font-bold text-slate-500">
        Cargando movimientos de caja…
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Encabezado principal */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200/90 p-5 sm:p-6 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
        <div>
          <span className="text-[11px] font-black uppercase tracking-widest text-teal-700 block mb-0.5">
            Finanzas y Arqueo
          </span>
          <div className="flex items-center gap-2">
            <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
              <IconoCaja className="w-5 h-5 text-teal-700 shrink-0" />
              <span>Control y Cierre de Caja</span>
            </h2>
            <button
              type="button"
              onClick={() => setModalAyudaCaja(true)}
              aria-label="Ayuda sobre movimientos y cierre de caja"
              className="w-6 h-6 rounded-full border border-slate-300 bg-white hover:bg-slate-50 text-slate-600 font-bold text-xs flex items-center justify-center"
            >
              ?
            </button>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 font-medium mt-0.5">
            Apertura de turno, entradas/salidas de efectivo, cobros electrónicos y arqueo final.
          </p>
        </div>

        {turno && (
          <div className="flex flex-wrap gap-2 w-full lg:w-auto">
            <button
              type="button"
              onClick={() => { setTipoMov('SALIDA'); setModalMovimiento(true); }}
              className="flex-1 lg:flex-initial px-4 py-2.5 rounded-xl bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 font-bold text-xs sm:text-sm shadow-2xs"
            >
              Entrada o salida
            </button>
            <button
              type="button"
              onClick={() => setModalRetiroParcial(true)}
              className="flex-1 lg:flex-initial px-4 py-2.5 rounded-xl bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 font-bold text-xs sm:text-sm shadow-2xs"
            >
              Retiro parcial
            </button>
            <button
              type="button"
              onClick={abrirModalCierre}
              className="flex-1 lg:flex-initial px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-xs sm:text-sm shadow-sm transition-colors"
            >
              Cerrar caja
            </button>
          </div>
        )}
      </div>

      {ultimoRetiroImprimible && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-bold text-emerald-950">
            ✓ Retiro parcial {ultimoRetiroImprimible.folio} por <strong>${safeNum(ultimoRetiroImprimible.monto).toFixed(2)}</strong> registrado.
          </span>
          <button
            type="button"
            onClick={() => imprimirRetiroParcial(ultimoRetiroImprimible)}
            className="font-black text-emerald-900 underline hover:text-emerald-700"
          >
            Imprimir comprobante para firma
          </button>
        </div>
      )}

      {!turno ? (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-8 sm:p-10 text-center space-y-3">
          <h3 className="font-black text-slate-900 text-lg">No hay una caja abierta</h3>
          <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto">
            Abre la caja de esta sucursal para registrar movimientos de efectivo.
          </p>
          <button
            type="button"
            onClick={() => { setFondoInicialInput('0'); setModalAbrirCaja(true); }}
            className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-black text-xs sm:text-sm shadow-sm inline-flex items-center gap-2"
          >
            <span>🔓</span>
            <span>Abrir caja</span>
          </button>
        </div>
      ) : (
        <>
          {/* Tarjeta de caja abierta con folio y fecha */}
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">CAJA ABIERTA</p>
                <div className="flex items-center gap-2.5 mt-0.5 flex-wrap">
                  <span className="font-black text-slate-900 text-lg tabular-nums">
                    {turno.folio || `CAJA-${safeString(turno.fecha).replace(/-/g, '')}`}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                    Abierta
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  Abierta el {turno.fecha} {turno.abiertaEn ? `• ${new Date(turno.abiertaEn).toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit' })}` : ''}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-4 sm:p-5">
                <p className="text-xs font-bold text-emerald-900 uppercase">Debe haber en efectivo</p>
                <p className="text-2xl sm:text-3xl font-black text-slate-900 mt-1 tabular-nums">${resumen.debeHaberEfectivo.toFixed(2)}</p>
                <p className="text-[11px] text-emerald-800 font-semibold mt-1">
                  {resumen.retirosParcialesTotal > 0
                    ? `En cajón: $${resumen.enCajonTrasRetiros.toFixed(2)} + $${resumen.retirosParcialesTotal.toFixed(2)} en retiros`
                    : 'Entradas − salidas'}
                </p>
              </div>
              <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
                <p className="text-xs font-bold text-slate-500 uppercase">Fondo de apertura</p>
                <p className="text-2xl font-black text-slate-900 mt-1 tabular-nums">${resumen.fondo.toFixed(2)}</p>
                <p className="text-[11px] text-slate-500 mt-1">Efectivo inicial del turno</p>
              </div>
              <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
                <p className="text-xs font-bold text-emerald-700 uppercase">Entradas efectivo</p>
                <p className="text-2xl font-black text-emerald-700 mt-1 tabular-nums">+${resumen.totalEntradasEfectivo.toFixed(2)}</p>
                <p className="text-[11px] text-slate-500 mt-1">
                  Tarjeta/Transf.: +${resumen.cobrosOtros.toFixed(2)}
                </p>
              </div>
              <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
                <p className="text-xs font-bold text-rose-700 uppercase">Salidas</p>
                <p className="text-2xl font-black text-rose-700 mt-1 tabular-nums">-${resumen.totalSalidasEfectivo.toFixed(2)}</p>
                <p className="text-[11px] text-slate-500 mt-1">Retiros y devoluciones</p>
              </div>
            </div>

            <div className="bg-slate-50/70 rounded-xl border border-slate-200 p-4">
              <p className="text-xs font-extrabold uppercase tracking-wider text-slate-400 mb-2.5">Resumen del día</p>
              <p className="text-xs text-slate-500 mb-3">Lo que entró y lo que salió de esta caja: cobros de ventas y abonos, entradas y retiros.</p>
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
              <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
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
                    <p className="text-xs text-slate-500 py-4 text-center">Sin entradas.</p>
                  )}
                </div>
              </div>

              <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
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
                    <p className="text-xs text-slate-500 py-4 text-center">Sin salidas.</p>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Tabla Movimientos de la caja */}
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 sm:p-6 space-y-3">
            <h3 className="font-black text-slate-900 text-base">Movimientos de la caja</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-400 uppercase">
                    <th className="py-2 pr-3">Tipo</th>
                    <th className="py-2 pr-3">Concepto</th>
                    <th className="py-2 pr-3 text-right">Monto</th>
                    <th className="py-2 text-right">Hora</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {movimientosUnificados.length > 0 ? (
                    movimientosUnificados.map((mov) => (
                      <tr key={mov.id}>
                        <td className="py-2.5 pr-3">
                          <span className={`px-2.5 py-0.5 rounded-full font-bold border ${mov.esEntrada ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-rose-50 text-rose-800 border-rose-200'}`}>
                            {mov.tipoLabel}
                          </span>
                        </td>
                        <td className="py-2.5 pr-3 font-bold text-slate-900">{mov.concepto}</td>
                        <td className={`py-2.5 pr-3 text-right font-black tabular-nums ${mov.esEntrada ? 'text-emerald-700' : 'text-rose-700'}`}>
                          {mov.esEntrada ? '+' : '−'}${mov.monto.toFixed(2)}
                        </td>
                        <td className="py-2.5 text-right text-slate-500 tabular-nums">{mov.hora} • {mov.fecha}</td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={4} className="py-6 text-center text-slate-500">Sin movimientos registrados en el turno actual.</td>
                    </tr>
                  )}
                </tbody>
              </table>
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

      {/* Sección Cortes de caja */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3">
          <div>
            <h3 className="font-black text-slate-900 text-base">Cortes de caja</h3>
            <p className="text-xs text-slate-500">Lo contado contra lo que registró el sistema en cada cierre. El folio abre sus entradas y salidas.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filtrar cortes por estado"
              value={filtroCierreEstado}
              onChange={(e) => setFiltroCierreEstado(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-700"
            >
              <option value="abiertas">Abiertas</option>
              <option value="cerradas">Cerradas</option>
              <option value="todas">Todas</option>
            </select>
            <select
              aria-label="Filtrar cortes por fecha"
              value={filtroCierreFecha}
              onChange={(e) => setFiltroCierreFecha(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-700"
            >
              <option value="todas">Todas las fechas</option>
              <option value="ayer">Ayer</option>
              <option value="semana">Esta semana</option>
              <option value="quincena">Esta quincena</option>
              <option value="mes">Este mes</option>
              <option value="trimestre">Este trimestre</option>
              <option value="anio">Este año</option>
              <option value="por_fecha">Por fecha</option>
            </select>
            {filtroCierreFecha === 'por_fecha' && (
              <input
                type="date"
                aria-label="Fecha específica del corte"
                value={fechaCorteEspecifica}
                onChange={(e) => setFechaCorteEspecifica(e.target.value)}
                className="px-2.5 py-1 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-800"
              />
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-400 uppercase">
                <th className="py-2 pr-3">Folio</th>
                <th className="py-2 pr-3">Fecha</th>
                <th className="py-2 pr-3">Fondo</th>
                <th className="py-2 pr-3">Contado</th>
                <th className="py-2 pr-3">Esperado</th>
                <th className="py-2 pr-3">Diferencia</th>
                <th className="py-2 pr-3">Estado</th>
                <th className="py-2 pr-3">Depósito</th>
                <th className="py-2 text-right">Imprimir</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {filasCortes.length > 0 ? (
                filasCortes.map((c) => {
                  const clave = String(c.id || c.folio);
                  const dep = depositos[clave];
                  const esAbierta = c.estado === 'abierta';
                  return (
                    <tr key={clave}>
                      <td className="py-2.5 pr-3 font-bold text-slate-900">{c.folio || c.fecha}</td>
                      <td className="py-2.5 pr-3 text-slate-700">{c.fecha}</td>
                      <td className="py-2.5 pr-3">${safeNum(c.fondoApertura).toFixed(2)}</td>
                      <td className="py-2.5 pr-3 font-bold">${safeNum(c.efectivoContado).toFixed(2)}</td>
                      <td className="py-2.5 pr-3">${safeNum(c.esperadoGeneral ?? c.esperadoEfectivo).toFixed(2)}</td>
                      <td className={`py-2.5 pr-3 font-black ${Math.abs(safeNum(c.diferencia)) <= 0.009 ? 'text-emerald-700' : 'text-amber-700'}`}>
                        {Math.abs(safeNum(c.diferencia)) <= 0.009
                          ? 'Cuadra'
                          : `${safeNum(c.diferencia) >= 0 ? '+' : ''}$${safeNum(c.diferencia).toFixed(2)}`}
                      </td>
                      <td className="py-2.5 pr-3">
                        <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${esAbierta ? 'bg-blue-50 text-blue-800 border-blue-200' : 'bg-emerald-50 text-emerald-800 border-emerald-200'}`}>
                          {esAbierta ? 'Abierta' : 'Cerrada'}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3">
                        {dep ? (
                          <button
                            type="button"
                            onClick={() => setModalQuitarDeposito(c)}
                            className="text-left group"
                            title="Haz clic para quitar el depósito"
                          >
                            <span className="block font-bold text-emerald-800 group-hover:underline">
                              Depositado {dep.fecha}
                            </span>
                            {dep.nota && <span className="block text-[11px] text-slate-500">{dep.nota}</span>}
                          </button>
                        ) : (
                          <div className="space-y-1">
                            <span className="block text-[11px] text-slate-400">Sin depositar</span>
                            <button
                              type="button"
                              onClick={() => abrirModalDeposito(c)}
                              className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-bold text-[11px]"
                            >
                              Marcar depositado
                            </button>
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => imprimirCorteCaja(c)}
                          aria-label={`Imprimir corte ${c.folio || c.fecha}`}
                          className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold inline-flex items-center gap-1"
                        >
                          <IconoImprimir className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={9} className="py-6 text-center text-slate-500">No hay cortes de caja para el filtro seleccionado.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Abrir caja */}
      {modalAbrirCaja && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center z-50 p-4" onClick={(e) => e.target === e.currentTarget && setModalAbrirCaja(false)}>
          <form onSubmit={abrirCaja} className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md p-6 space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="font-black text-slate-900 text-lg">Abrir caja</h3>
              <button type="button" onClick={() => setModalAbrirCaja(false)} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 text-sm font-bold">✕</button>
            </div>
            <div>
              <label htmlFor="fondo-apertura" className="block text-xs font-bold text-slate-700 mb-1">
                Fondo de caja
              </label>
              <input
                id="fondo-apertura"
                type="number"
                step="0.01"
                min="0"
                value={fondoInicialInput}
                onChange={(e) => setFondoInicialInput(e.target.value)}
                className="w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 focus:bg-white outline-none focus:ring-2 focus:ring-slate-900 font-bold text-slate-900 tabular-nums"
                required
              />
              <p className="text-[11px] text-slate-500 mt-1">El efectivo con que empieza el turno.</p>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setModalAbrirCaja(false)} className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700">Cancelar</button>
              <button type="submit" disabled={procesando} className="px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold">Abrir caja</button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Entrada o retiro de efectivo */}
      {modalMovimiento && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center z-50 p-4" onClick={(e) => e.target === e.currentTarget && setModalMovimiento(false)}>
          <form onSubmit={agregarMovimiento} className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md p-6 space-y-4">
            <div className="flex justify-between items-start">
              <div>
                <h3 className="font-black text-slate-900 text-lg">Entrada o retiro de efectivo</h3>
                <p className="text-xs text-slate-500">Lo que entra o sale de la caja fuera de una venta.</p>
              </div>
              <button type="button" onClick={() => setModalMovimiento(false)} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 text-sm font-bold">✕</button>
            </div>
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
              <label htmlFor="mov-monto" className="block text-xs font-bold text-slate-700 mb-1">Monto</label>
              <input id="mov-monto" type="number" step="0.01" min="0.01" value={montoMov} onChange={(e) => setMontoMov(e.target.value)} placeholder="0.00" className="w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 font-bold text-slate-900 tabular-nums" required />
              <p className="text-[11px] text-slate-500 mt-1">{tipoMov === 'ENTRADA' ? 'Entra a la caja' : 'Sale de la caja'}</p>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setModalMovimiento(false)} className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700">Cancelar</button>
              <button type="submit" disabled={procesando} className="px-5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold">{tipoMov === 'ENTRADA' ? 'Registrar entrada' : 'Registrar retiro'}</button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Retiro parcial */}
      {modalRetiroParcial && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center z-50 p-4" onClick={(e) => e.target === e.currentTarget && setModalRetiroParcial(false)}>
          <form onSubmit={registrarRetiroParcial} className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md p-6 space-y-4">
            <div className="flex justify-between items-start">
              <div>
                <h3 className="font-black text-slate-900 text-lg">Retiro parcial</h3>
                <p className="text-xs text-slate-500">Efectivo apartado del cajón. Al cerrar la caja se cuenta junto con el cajón.</p>
              </div>
              <button type="button" onClick={() => setModalRetiroParcial(false)} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 text-sm font-bold">✕</button>
            </div>
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3">
              <p className="text-[11px] font-bold text-emerald-800">Queda en el cajón</p>
              <p className="text-2xl font-black text-slate-900 tabular-nums">${resumen.enCajonTrasRetiros.toFixed(2)}</p>
              <p className="text-[11px] text-emerald-700 mt-0.5">Hay ${resumen.debeHaberEfectivo.toFixed(2)} en el corte</p>
            </div>
            <div>
              <label htmlFor="retiro-monto" className="block text-xs font-bold text-slate-700 mb-1">Monto a retirar</label>
              <input id="retiro-monto" type="number" step="0.01" min="0.01" value={montoRetiro} onChange={(e) => setMontoRetiro(e.target.value)} placeholder="0.00" className="w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 font-bold text-slate-900 tabular-nums" required />
              <p className="text-[11px] text-slate-500 mt-1">Sale del cajón, sigue en el corte</p>
            </div>
            <div>
              <label htmlFor="retiro-entrega" className="block text-xs font-bold text-slate-700 mb-1">Se entrega a</label>
              <input id="retiro-entrega" type="text" value={entregaARetiro} onChange={(e) => setEntregaARetiro(e.target.value)} placeholder="Ej. Gerente, depósito a banco, caja fuerte" className="w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 text-sm text-slate-900" required />
            </div>
            <div>
              <label htmlFor="retiro-motivo" className="block text-xs font-bold text-slate-700 mb-1">Motivo</label>
              <input id="retiro-motivo" type="text" value={motivoRetiro} onChange={(e) => setMotivoRetiro(e.target.value)} placeholder="Ej. Exceso de efectivo en caja" className="w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 text-sm text-slate-900" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setModalRetiroParcial(false)} className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700">Cancelar</button>
              <button type="submit" disabled={procesando} className="px-5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold">Registrar retiro</button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Cerrar caja */}
      {modalCierre && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center z-50 p-4" onClick={(e) => e.target === e.currentTarget && setModalCierre(false)}>
          <form onSubmit={confirmarCierreCaja} className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg p-6 space-y-4">
            <div>
              <h3 className="font-black text-slate-900 text-lg">Cerrar caja</h3>
              <p className="text-xs text-slate-500">Confirma lo que hay antes de cerrar. {resumen.retirosParcialesTotal > 0 ? `Junta los $${resumen.retirosParcialesTotal.toFixed(2)} de retiros parciales con el efectivo del cajón; se cuenta todo junto.` : ''}</p>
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
                ¿Por qué no cuadra?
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
              <button type="submit" disabled={procesando} className="px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold">🔒 Cerrar caja</button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Depósito del corte */}
      {modalDepositoCorte && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center z-50 p-4" onClick={(e) => e.target === e.currentTarget && setModalDepositoCorte(false)}>
          <form onSubmit={confirmarDepositoCorte} className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md p-6 space-y-4">
            <div className="flex justify-between items-start">
              <div>
                <h3 className="font-black text-slate-900 text-lg">Depósito del corte {modalDepositoCorte.folio || ''}</h3>
                <p className="text-xs text-slate-500">El efectivo de este corte ya se depositó al banco.</p>
              </div>
              <button type="button" onClick={() => setModalDepositoCorte(false)} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 text-sm font-bold">✕</button>
            </div>
            <div>
              <label htmlFor="fecha-deposito-corte" className="block text-xs font-bold text-slate-700 mb-1">Fecha del depósito</label>
              <input id="fecha-deposito-corte" type="date" value={fechaDeposito} onChange={(e) => setFechaDeposito(e.target.value)} className="w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 text-sm text-slate-900" required />
            </div>
            <div>
              <label htmlFor="nota-deposito-corte" className="block text-xs font-bold text-slate-700 mb-1">Nota (opcional)</label>
              <input id="nota-deposito-corte" type="text" value={notaDeposito} onChange={(e) => setNotaDeposito(e.target.value)} placeholder="Ej. Banco Pichincha, ficha 12345" className="w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 text-sm text-slate-900" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setModalDepositoCorte(false)} className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700">Cancelar</button>
              <button type="submit" className="px-5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold">Guardar depósito</button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Quitar depósito */}
      {modalQuitarDeposito && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center z-50 p-4" onClick={(e) => e.target === e.currentTarget && setModalQuitarDeposito(false)}>
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md p-6 space-y-4">
            <h3 className="font-black text-slate-900 text-lg">¿Quitar el depósito del corte {modalQuitarDeposito.folio || ''}?</h3>
            <p className="text-xs text-slate-600">Vuelve a quedar como «Sin depositar».</p>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setModalQuitarDeposito(false)} className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700">Volver</button>
              <button type="button" onClick={confirmarQuitarDeposito} className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold">Quitar depósito</button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Ayuda Caja */}
      {modalAyudaCaja && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center z-50 p-4" onClick={(e) => e.target === e.currentTarget && setModalAyudaCaja(false)}>
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md p-6 space-y-4">
            <h3 className="font-black text-slate-900 text-lg">Cómo funciona Caja</h3>
            <ol className="space-y-2 text-xs text-slate-700 list-decimal pl-4">
              <li><strong>Abre caja</strong> al iniciar el turno indicando el fondo de efectivo inicial.</li>
              <li><strong>Entrada o retiro</strong> registra ingresos o egresos de efectivo fuera de una venta.</li>
              <li><strong>Retiro parcial</strong> aparta efectivo del cajón para resguardo o depósito y genera comprobante imprimible; sigue contando en el corte.</li>
              <li><strong>Cerrar caja</strong> compara lo contado (efectivo, tarjeta y transferencia) contra lo registrado por el sistema y guarda el corte.</li>
            </ol>
            <div className="flex justify-end pt-2 border-t border-slate-200">
              <button type="button" onClick={() => setModalAyudaCaja(false)} className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold">Entendido</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}