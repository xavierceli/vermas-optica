import { useState, useEffect, useMemo } from 'react';
import { localDb, createUuid, nowIso } from './localDb';
import { hoyISO } from './fichaClinica';
import { safeNum, safeString } from './utilidades';
import { mostrarAviso } from './avisos';
import { IconoCaja } from './componentes/Iconos.jsx';

const KEY_TURNO = 'caja_turno_actual';
const KEY_CIERRES = 'caja_historial_cierres';

export default function Caja({ pedidos = [], confirmar }) {
  const hoy = hoyISO();
  const [turno, setTurno] = useState(null);
  const [cierres, setCierres] = useState([]);
  const [pagosLocales, setPagosLocales] = useState([]);
  const [cargando, setCargando] = useState(true);

  const [fondoInicialInput, setFondoInicialInput] = useState('0');
  const [tipoMov, setTipoMov] = useState('SALIDA');
  const [montoMov, setMontoMov] = useState('');
  const [motivoMov, setMotivoMov] = useState('');
  const [efectivoContado, setEfectivoContado] = useState('');
  const [notaCierre, setNotaCierre] = useState('');
  const [mostrarCierre, setMostrarCierre] = useState(false);

  useEffect(() => {
    let activo = true;
    Promise.all([
      localDb.meta.get(KEY_TURNO),
      localDb.meta.get(KEY_CIERRES),
      localDb.payments.toArray()
    ])
      .then(([metaTurno, metaCierres, pagos]) => {
        if (!activo) return;
        setTurno(metaTurno?.value || null);
        setCierres(Array.isArray(metaCierres?.value) ? metaCierres.value : []);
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
    const fondo = Math.max(0, safeNum(fondoInicialInput));
    const nuevo = {
      id: createUuid(),
      fecha: hoy,
      abiertaEn: nowIso(),
      fondoApertura: fondo,
      movimientos: []
    };
    await guardarTurno(nuevo);
    setFondoInicialInput('0');
    mostrarAviso(`Caja abierta con fondo de $${fondo.toFixed(2)}.`, 'success');
  };

  const agregarMovimiento = async (e) => {
    e.preventDefault();
    if (!turno) return;
    const monto = safeNum(montoMov);
    if (monto <= 0) {
      return mostrarAviso('Ingresa un monto mayor a 0.', 'warning');
    }
    const motivo = safeString(motivoMov).trim();
    if (!motivo) {
      return mostrarAviso('Escribe el motivo del movimiento.', 'warning');
    }
    const nuevoMov = {
      id: createUuid(),
      tipo: tipoMov,
      monto,
      motivo,
      hora: new Date().toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit' }),
      fecha: hoy
    };
    const actualizado = {
      ...turno,
      movimientos: [nuevoMov, ...(turno.movimientos || [])]
    };
    await guardarTurno(actualizado);
    setMontoMov('');
    setMotivoMov('');
    mostrarAviso(`${tipoMov === 'ENTRADA' ? 'Entrada' : 'Salida'} registrada por $${monto.toFixed(2)}.`, 'success');
  };

  const resumen = useMemo(() => {
    const fechaCorte = turno?.fecha || hoy;
    const mapaPedidos = new Map(
      (pedidos || []).map(p => [safeString(p?.pedido_id || p?.id), p])
    );

    const pagosDelDia = pagosLocales.filter(p => {
      const f = safeString(p?.createdAt || p?.fecha).slice(0, 10);
      return f === fechaCorte;
    });

    let cobrosEfectivo = 0;
    let cobrosOtros = 0;
    let reembolsosEfectivo = 0;
    let reembolsosOtros = 0;

    const detallePagos = [];
    for (const p of pagosDelDia) {
      const monto = safeNum(p?.monto);
      const metodo = safeString(p?.metodo || 'Efectivo');
      const esEfectivo = metodo.toLowerCase().includes('efectivo');
      const esReembolso = safeString(p?.tipo).toUpperCase() === 'REEMBOLSO' || monto < 0;
      const absMonto = Math.abs(monto);

      if (esReembolso) {
        if (esEfectivo) reembolsosEfectivo += absMonto;
        else reembolsosOtros += absMonto;
      } else {
        if (esEfectivo) cobrosEfectivo += absMonto;
        else cobrosOtros += absMonto;
      }

      const pedidoRel = mapaPedidos.get(safeString(p?.saleId));
      detallePagos.push({
        id: p.id,
        paciente: safeString(pedidoRel?.nombre) || 'Cliente',
        metodo,
        monto: absMonto,
        esReembolso,
        hora: p?.createdAt ? new Date(p.createdAt).toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit' }) : ''
      });
    }

    const movsManuales = turno?.movimientos || [];
    const entradasManuales = movsManuales
      .filter(m => m.tipo === 'ENTRADA')
      .reduce((acc, m) => acc + safeNum(m.monto), 0);
    const salidasManuales = movsManuales
      .filter(m => m.tipo === 'SALIDA')
      .reduce((acc, m) => acc + safeNum(m.monto), 0);

    const fondo = safeNum(turno?.fondoApertura);
    const totalEntradasEfectivo = cobrosEfectivo + entradasManuales;
    const totalSalidasEfectivo = reembolsosEfectivo + salidasManuales;
    const debeHaberEfectivo = fondo + totalEntradasEfectivo - totalSalidasEfectivo;

    return {
      fondo,
      cobrosEfectivo,
      cobrosOtros,
      reembolsosEfectivo,
      reembolsosOtros,
      entradasManuales,
      salidasManuales,
      totalEntradasEfectivo,
      totalSalidasEfectivo,
      debeHaberEfectivo,
      detallePagos
    };
  }, [turno, pagosLocales, pedidos, hoy]);

  const cerrarCaja = async (e) => {
    e.preventDefault();
    if (!turno) return;
    const contado = safeNum(efectivoContado);
    const diferencia = Number((contado - resumen.debeHaberEfectivo).toFixed(2));
    const ok = typeof confirmar === 'function'
      ? await confirmar(`¿Cerrar la caja con $${contado.toFixed(2)} contados? (Esperado en efectivo: $${resumen.debeHaberEfectivo.toFixed(2)}, diferencia: $${diferencia.toFixed(2)})`)
      : true;
    if (!ok) return;

    const registroCierre = {
      id: turno.id,
      fecha: turno.fecha,
      cerradaEn: nowIso(),
      fondoApertura: resumen.fondo,
      entradasEfectivo: resumen.totalEntradasEfectivo,
      salidasEfectivo: resumen.totalSalidasEfectivo,
      esperadoEfectivo: resumen.debeHaberEfectivo,
      efectivoContado: contado,
      diferencia,
      cobrosOtrosMedios: resumen.cobrosOtros,
      nota: safeString(notaCierre).trim()
    };

    const nuevosCierres = [registroCierre, ...cierres].slice(0, 30);
    setCierres(nuevosCierres);
    await localDb.meta.put({ key: KEY_CIERRES, value: nuevosCierres, updatedAt: nowIso() });
    await localDb.meta.delete(KEY_TURNO);
    setTurno(null);
    setEfectivoContado('');
    setNotaCierre('');
    setMostrarCierre(false);
    mostrarAviso('Cierre de caja guardado en este equipo.', 'success');
  };

  if (cargando) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm font-bold text-slate-500">
        Cargando movimientos de caja…
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Cabecera */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 sm:p-6 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-xl sm:text-2xl font-black tabular-nums text-slate-900"><IconoCaja className="w-5 h-5 text-teal-700 inline-block mr-1.5 -mt-0.5" />Caja Diaria</h2>
            <span className={`px-2.5 py-0.5 rounded-full text-xs font-black border ${turno ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-slate-100 text-slate-600 border-slate-200'}`}>
              {turno ? `Abierta (${turno.fecha})` : 'Cerrada'}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 font-medium mt-0.5">
            Arqueo de efectivo, entradas/salidas manuales y resumen de cobros del día en este equipo.
          </p>
        </div>

        {turno && (
          <button
            type="button"
            onClick={() => setMostrarCierre(v => !v)}
            className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs sm:text-sm shadow-sm transition-all"
          >
            {mostrarCierre ? 'Cancelar cierre' : '🔒 Cerrar Caja'}
          </button>
        )}
      </div>

      {/* Apertura de caja si no hay turno activo */}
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
              className="w-full p-3 border border-slate-300 rounded-xl bg-slate-50 focus:bg-white outline-none focus:ring-2 focus:ring-teal-500 font-bold text-slate-900"
              required
            />
          </div>
          <button
            type="submit"
            className="w-full py-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-black text-sm shadow-sm transition-all"
          >
            🔓 Abrir Caja
          </button>
        </form>
      ) : (
        <>
          {/* Formulario de cierre */}
          {mostrarCierre && (
            <form onSubmit={cerrarCaja} className="bg-amber-50/70 border border-amber-300 rounded-2xl p-5 sm:p-6 space-y-4">
              <h3 className="font-black text-amber-950 text-base">Arqueo y Cierre de Turno</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="efectivo-contado" className="block text-xs font-bold text-slate-800 mb-1">
                    Efectivo contado en gaveta ($) — Esperado: ${resumen.debeHaberEfectivo.toFixed(2)}
                  </label>
                  <input
                    id="efectivo-contado"
                    type="number"
                    step="0.01"
                    min="0"
                    value={efectivoContado}
                    onChange={(e) => setEfectivoContado(e.target.value)}
                    placeholder={resumen.debeHaberEfectivo.toFixed(2)}
                    className="w-full p-2.5 border border-amber-300 rounded-xl bg-white outline-none focus:ring-2 focus:ring-amber-500 font-black text-slate-900"
                    required
                  />
                </div>
                <div>
                  <label htmlFor="nota-cierre" className="block text-xs font-bold text-slate-800 mb-1">Nota del cierre (opcional)</label>
                  <input
                    id="nota-cierre"
                    type="text"
                    value={notaCierre}
                    onChange={(e) => setNotaCierre(e.target.value)}
                    placeholder="Ej. Todo cuadrado sin novedad"
                    className="w-full p-2.5 border border-amber-300 rounded-xl bg-white outline-none focus:ring-2 focus:ring-amber-500 text-sm text-slate-900"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="px-6 py-2.5 rounded-xl bg-amber-800 hover:bg-amber-900 text-white font-black text-sm shadow-sm"
              >
                Confirmar Cierre de Caja
              </button>
            </form>
          )}

          {/* 4 KPIs estilo Clarya */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="bg-slate-900 text-white rounded-2xl p-4 sm:p-5 shadow-sm">
              <p className="text-xs font-bold text-slate-300 uppercase">Debe haber en efectivo</p>
              <p className="text-2xl sm:text-3xl font-black tabular-nums mt-1">${resumen.debeHaberEfectivo.toFixed(2)}</p>
              <p className="text-[11px] text-teal-300 font-semibold mt-1">Fondo + Entradas - Salidas</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm">
              <p className="text-xs font-bold text-slate-500 uppercase">Fondo de apertura</p>
              <p className="text-2xl font-black tabular-nums text-slate-900 mt-1">${resumen.fondo.toFixed(2)}</p>
              <p className="text-[11px] text-slate-500 mt-1">Base inicial</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm">
              <p className="text-xs font-bold text-emerald-700 uppercase">Entradas efectivo</p>
              <p className="text-2xl font-black tabular-nums text-emerald-700 mt-1">+${resumen.totalEntradasEfectivo.toFixed(2)}</p>
              <p className="text-[11px] text-slate-500 mt-1">Otros medios: +${resumen.cobrosOtros.toFixed(2)}</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm">
              <p className="text-xs font-bold text-rose-700 uppercase">Salidas efectivo</p>
              <p className="text-2xl font-black tabular-nums text-rose-700 mt-1">-${resumen.totalSalidasEfectivo.toFixed(2)}</p>
              <p className="text-[11px] text-slate-500 mt-1">Retiros y reembolsos</p>
            </div>
          </div>

          {/* Registrar entrada/salida manual + detalle */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <form onSubmit={agregarMovimiento} className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 space-y-4">
              <h3 className="font-black text-slate-900 text-base">Registrar Movimiento Manual</h3>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setTipoMov('SALIDA')}
                  className={`py-2 rounded-xl text-xs font-black border ${tipoMov === 'SALIDA' ? 'bg-rose-600 text-white border-rose-600' : 'bg-slate-50 text-slate-700 border-slate-200'}`}
                >
                  ➖ Salida / Retiro
                </button>
                <button
                  type="button"
                  onClick={() => setTipoMov('ENTRADA')}
                  className={`py-2 rounded-xl text-xs font-black border ${tipoMov === 'ENTRADA' ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-slate-50 text-slate-700 border-slate-200'}`}
                >
                  ➕ Entrada
                </button>
              </div>
              <div>
                <label htmlFor="monto-mov" className="block text-xs font-bold text-slate-700 mb-1">Monto ($)</label>
                <input
                  id="monto-mov"
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={montoMov}
                  onChange={(e) => setMontoMov(e.target.value)}
                  placeholder="0.00"
                  className="w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 focus:bg-white outline-none focus:ring-2 focus:ring-teal-500 font-bold text-slate-900 text-sm"
                  required
                />
              </div>
              <div>
                <label htmlFor="motivo-mov" className="block text-xs font-bold text-slate-700 mb-1">Motivo</label>
                <input
                  id="motivo-mov"
                  type="text"
                  value={motivoMov}
                  onChange={(e) => setMotivoMov(e.target.value)}
                  placeholder="Ej. Compra de insumos / Retiro parcial"
                  className="w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 focus:bg-white outline-none focus:ring-2 focus:ring-teal-500 text-sm text-slate-900"
                  required
                />
              </div>
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm"
              >
                Guardar movimiento
              </button>
            </form>

            <div className="lg:col-span-2 bg-white rounded-2xl shadow-sm border border-slate-200 p-5 space-y-4">
              <h3 className="font-black text-slate-900 text-base">Movimientos del Turno ({turno.fecha})</h3>

              {(turno.movimientos || []).length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-slate-400">Entradas y salidas manuales</p>
                  {turno.movimientos.map(m => (
                    <div key={m.id} className="flex justify-between items-center p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                      <div>
                        <span className="font-bold text-slate-900">{m.motivo}</span>
                        <span className="text-slate-500 ml-2">{m.hora}</span>
                      </div>
                      <span className={`font-black ${m.tipo === 'ENTRADA' ? 'text-emerald-700' : 'text-rose-700'}`}>
                        {m.tipo === 'ENTRADA' ? '+' : '-'}${safeNum(m.monto).toFixed(2)}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <div className="space-y-2">
                <p className="text-xs font-extrabold uppercase tracking-wider text-slate-400">Cobros y reembolsos de pedidos</p>
                {resumen.detallePagos.length > 0 ? (
                  <div className="divide-y divide-slate-100">
                    {resumen.detallePagos.map(p => (
                      <div key={p.id} className="py-2 flex justify-between items-center text-xs">
                        <div>
                          <span className="font-bold text-slate-900">{p.paciente}</span>
                          <span className="text-slate-500 ml-2">{p.metodo} {p.hora ? `• ${p.hora}` : ''}</span>
                        </div>
                        <span className={`font-black ${p.esReembolso ? 'text-rose-700' : 'text-emerald-700'}`}>
                          {p.esReembolso ? '-' : '+'}${p.monto.toFixed(2)}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 py-3">Sin cobros registrados hoy en este dispositivo.</p>
                )}
              </div>
            </div>
          </div>
        </>
      )}

      {/* Historial de cierres */}
      {cierres.length > 0 && (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 sm:p-6">
          <h3 className="font-black text-slate-900 text-base mb-3">Últimos Cierres de Caja</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 uppercase">
                  <th className="py-2 pr-3">Fecha</th>
                  <th className="py-2 pr-3">Fondo</th>
                  <th className="py-2 pr-3">Esperado</th>
                  <th className="py-2 pr-3">Contado</th>
                  <th className="py-2 pr-3">Diferencia</th>
                  <th className="py-2">Nota</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {cierres.map(c => (
                  <tr key={c.id}>
                    <td className="py-2 pr-3 font-bold text-slate-900">{c.fecha}</td>
                    <td className="py-2 pr-3">${safeNum(c.fondoApertura).toFixed(2)}</td>
                    <td className="py-2 pr-3">${safeNum(c.esperadoEfectivo).toFixed(2)}</td>
                    <td className="py-2 pr-3 font-bold">${safeNum(c.efectivoContado).toFixed(2)}</td>
                    <td className={`py-2 pr-3 font-black ${c.diferencia === 0 ? 'text-emerald-700' : 'text-amber-700'}`}>
                      {c.diferencia >= 0 ? '+' : ''}${safeNum(c.diferencia).toFixed(2)}
                    </td>
                    <td className="py-2 text-slate-600">{c.nota || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
