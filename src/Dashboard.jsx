import { useState, useEffect, useMemo } from 'react';
import { safeNum, safeString } from './utilidades';
import { nombreDelMes, nombreCortoDelMes } from './fechas.js';
import { hoyISO } from './fichaClinica';
import { calcularSaldo } from './reglas';
import { localDb, createUuid, nowIso } from './localDb';
import { supabase } from './supabaseClient';
import { mostrarAviso } from './avisos';
import { IconoClinica, IconoPedidos, IconoHistorial, IconoAgenda } from './componentes/Iconos.jsx';

function fechaLargaEspanol() {
  try {
    const texto = new Intl.DateTimeFormat('es-EC', {
      timeZone: 'America/Guayaquil',
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    }).format(new Date());
    return texto.charAt(0).toUpperCase() + texto.slice(1);
  } catch {
    return hoyISO();
  }
}

export default function Dashboard({
  stats,
  historial,
  pedidos,
  inventario,
  onIrA,
  onNuevaConsulta,
  onVentaDirecta,
  onAbrirPedido,
}) {
  const [periodo, setPeriodo] = useState('total');
  const [metaMensual, setMetaMensual] = useState(3000);
  const [editandoMeta, setEditandoMeta] = useState(false);
  const [metaInput, setMetaInput] = useState('3000');

  const [citasHoy, setCitasHoy] = useState([]);
  const [modalPacienteRapido, setModalPacienteRapido] = useState(false);
  const [pacRapidoNombre, setPacRapidoNombre] = useState('');
  const [pacRapidoCedula, setPacRapidoCedula] = useState('');
  const [pacRapidoTel, setPacRapidoTel] = useState('');
  const [pacRapidoNac, setPacRapidoNac] = useState('');

  const hoy = hoyISO();

  useEffect(() => {
    let activo = true;
    localDb.meta.get('meta_mensual_ventas')
      .then((row) => {
        if (!activo) return;
        const v = safeNum(row?.value);
        if (v > 0) {
          setMetaMensual(v);
          setMetaInput(String(v));
        }
      })
      .catch(() => {});

    localDb.meta.get('agenda_citas_cache')
      .then((row) => {
        if (!activo) return;
        const lista = Array.isArray(row?.value) ? row.value : [];
        setCitasHoy(lista.filter((c) => safeString(c?.fecha) === hoy && c?.estado !== 'Cancelada'));
      })
      .catch(() => {});

    if (navigator.onLine) {
      supabase
        .from('citas_agenda')
        .select('*')
        .eq('fecha', hoy)
        .order('hora', { ascending: true })
        .then(({ data, error }) => {
          if (!activo || error || !Array.isArray(data)) return;
          setCitasHoy(data.filter((c) => c?.estado !== 'Cancelada'));
        })
        .catch(() => {});
    }

    return () => {
      activo = false;
    };
  }, [hoy]);

  const guardarMetaMensual = async (e) => {
    e.preventDefault();
    const val = Math.max(100, safeNum(metaInput));
    setMetaMensual(val);
    setEditandoMeta(false);
    await localDb.meta.put({ key: 'meta_mensual_ventas', value: val, updatedAt: nowIso() });
  };

  const guardarPacienteRapido = async (e) => {
    e.preventDefault();
    const nombre = safeString(pacRapidoNombre).trim();
    if (!nombre) return mostrarAviso('Escribe el nombre del paciente.', 'warning');
    const id = createUuid();
    await localDb.patients.put({
      id,
      cedula: safeString(pacRapidoCedula).trim() || `TMP-${Date.now().toString().slice(-6)}`,
      nombre,
      telefono: safeString(pacRapidoTel).trim(),
      fecha_nacimiento: pacRapidoNac || '',
      updatedAt: nowIso(),
    });
    setPacRapidoNombre('');
    setPacRapidoCedula('');
    setPacRapidoTel('');
    setPacRapidoNac('');
    setModalPacienteRapido(false);
    mostrarAviso(`Paciente "${nombre}" registrado en el directorio.`, 'success');
  };

  const resumenOperativo = useMemo(() => {
    const consultas = Array.isArray(historial) ? historial : [];
    const ventas = Array.isArray(pedidos) ? pedidos : [];

    const consultasHoy = consultas.filter((c) => safeString(c?.fecha).slice(0, 10) === hoy).length;

    const ventasActivas = ventas.filter((v) => safeString(v?.estado).trim().toLowerCase() !== 'anulado');
    const ventasHoy = ventasActivas.filter((v) => safeString(v?.fecha_venta || v?.fecha).slice(0, 10) === hoy);
    const totalVentasHoy = ventasHoy.reduce((acc, v) => acc + safeNum(v?.venta), 0);

    const enLaboratorio = ventasActivas.filter((v) => safeString(v?.estado).trim().toLowerCase() === 'en laboratorio').length;
    const listosEntrega = ventasActivas.filter((v) => {
      const est = safeString(v?.estado).trim().toLowerCase();
      return est.includes('listo') || est.includes('terminado');
    }).length;
    const porCobrar = ventasActivas.filter((v) => calcularSaldo(safeNum(v?.venta), v?.descuento, safeNum(v?.abono)) > 0.01).length;

    const recientes = [...ventasActivas]
      .sort((a, b) => safeString(b?.fecha_venta || b?.fecha).localeCompare(safeString(a?.fecha_venta || a?.fecha)))
      .slice(0, 5);

    return {
      consultasHoy,
      cantidadVentasHoy: ventasHoy.length,
      totalVentasHoy,
      enLaboratorio,
      listosEntrega,
      porCobrar,
      recientes,
    };
  }, [historial, pedidos, hoy]);

  const { topArmazones, topLentes, topTratamientos, alertasStock } = useMemo(() => {
    const armazonesVendidos = {};
    const lentesVendidos = {};
    const tratamientos = {
      'AR Verde': 0,
      'AR Azul': 0,
      'Filtro Azul': 0,
      'Fotocromático': 0,
      'Transition': 0,
      'Tinturado': 0,
    };

    const fuenteVentas = Array.isArray(pedidos) ? pedidos : (historial || []);
    const pedidosVistos = new Set();

    for (const item of fuenteVentas) {
      if (!item) continue;

      const estadoVenta = safeString(item.estado).trim().toLowerCase();
      if (estadoVenta === 'anulado') continue;

      const tieneVentaActiva =
        (estadoVenta !== '' && estadoVenta !== 'ninguno') ||
        safeNum(item.venta) > 0 ||
        Boolean(safeString(item.pedido_id).trim());
      if (!tieneVentaActiva) continue;

      const claveVenta = safeString(item.pedido_id).trim() || safeString(item.id).trim();
      if (claveVenta) {
        if (pedidosVistos.has(claveVenta)) continue;
        pedidosVistos.add(claveVenta);
      }

      const codArmazon = safeString(item.codigo_armazon).toUpperCase().trim();
      if (codArmazon && codArmazon !== '2905') {
        armazonesVendidos[codArmazon] = (armazonesVendidos[codArmazon] || 0) + 1;
      }

      const tipoLente = safeString(item.tipo_lente).trim();
      if (tipoLente) {
        lentesVendidos[tipoLente] = (lentesVendidos[tipoLente] || 0) + 1;
      }

      if (item.tratam_ar === 'SI') tratamientos['AR Verde'] += 1;
      if (item.tratam_ar_azul === 'SI') tratamientos['AR Azul'] += 1;
      if (item.tratam_azul === 'SI') tratamientos['Filtro Azul'] += 1;
      if (item.tratam_foto === 'SI') tratamientos['Fotocromático'] += 1;
      if (item.tratam_trans === 'SI') tratamientos['Transition'] += 1;
      if (item.tratam_tinturado === 'SI') tratamientos['Tinturado'] += 1;
    }

    return {
      topArmazones: Object.entries(armazonesVendidos).sort((a, b) => b[1] - a[1]).slice(0, 5),
      topLentes: Object.entries(lentesVendidos).sort((a, b) => b[1] - a[1]),
      topTratamientos: Object.entries(tratamientos).filter((t) => t[1] > 0).sort((a, b) => b[1] - a[1]),
      alertasStock: (inventario || []).filter((i) => i && i.tipo_producto === 'Accesorio' && safeNum(i.stock) <= 2),
    };
  }, [historial, pedidos, inventario]);

  const metricasVisibles = useMemo(() => {
    const base = stats || {};
    if (periodo === 'mes') {
      return {
        titulo: `Mes Actual (${nombreDelMes()})`,
        ingresos: base.ingresosMes || 0,
        cobrado: base.cobradoMes || 0,
        porCobrar: base.porCobrarMes || 0,
        consultas: base.consultasMes || 0,
        vendidos: base.lentesVendidosMes || 0,
      };
    }
    if (periodo === 'anio') {
      return {
        titulo: `Año Actual (${new Date().getFullYear()})`,
        ingresos: base.ingresosAnio || 0,
        cobrado: base.cobradoAnio || 0,
        porCobrar: base.porCobrarAnio || 0,
        consultas: base.consultasAnio || 0,
        vendidos: base.lentesVendidosAnio || 0,
      };
    }
    return {
      titulo: 'Histórico Total',
      ingresos: base.ingresosTotales || 0,
      cobrado: base.totalCobrado || 0,
      porCobrar: base.porCobrar || 0,
      consultas: base.totalConsultas || 0,
      vendidos: base.lentesVendidos || 0,
    };
  }, [stats, periodo]);

  const navegar = (vista) => {
    if (typeof onIrA === 'function') onIrA(vista);
  };

  return (
    <div className="space-y-6">
      {/* Cabecera estilo Clarya + KPIs principales */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 sm:p-6 space-y-6">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          <div>
            <span className="text-[11px] font-extrabold uppercase tracking-widest text-teal-700">
              OPERACIÓN • VER+ ÓPTICA
            </span>
            <h2 className="text-2xl sm:text-3xl font-black text-slate-900 mt-0.5">
              Hola, Xavier
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 font-medium mt-0.5">
              {fechaLargaEspanol()}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => navegar('seguimiento_entregas')}
              className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold"
            >
              👓 Entregas ({resumenOperativo.listosEntrega} listas)
            </button>
            <button
              type="button"
              onClick={() => navegar('caja')}
              className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold"
            >
              💵 Caja diaria
            </button>
          </div>
        </div>

        {/* 4 KPIs operativos */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <button
            type="button"
            onClick={() => navegar('pedidos_lista')}
            className="text-left bg-slate-50 hover:bg-slate-100/80 border border-slate-200 rounded-2xl p-4 transition"
          >
            <p className="text-xs font-bold text-slate-500 uppercase tracking-wide">Ventas de hoy</p>
            <p className="text-2xl sm:text-3xl font-black tabular-nums text-slate-900 mt-1">
              {resumenOperativo.cantidadVentasHoy}
            </p>
            <p className="text-xs font-bold text-teal-700 mt-1 tabular-nums">
              ${resumenOperativo.totalVentasHoy.toFixed(2)} cobrado hoy
            </p>
          </button>

          <button
            type="button"
            onClick={() => navegar('agenda')}
            className="text-left bg-slate-50 hover:bg-slate-100/80 border border-slate-200 rounded-2xl p-4 transition"
          >
            <p className="text-xs font-bold text-slate-500 uppercase tracking-wide">Citas de hoy</p>
            <p className="text-2xl sm:text-3xl font-black tabular-nums text-slate-900 mt-1">
              {citasHoy.length}
            </p>
            <p className="text-xs font-semibold text-slate-500 mt-1">en la agenda</p>
          </button>

          <button
            type="button"
            onClick={() => navegar('ordenes_lab')}
            className="text-left bg-amber-50/70 hover:bg-amber-50 border border-amber-200 rounded-2xl p-4 transition"
          >
            <p className="text-xs font-bold text-amber-800 uppercase tracking-wide">En laboratorio</p>
            <p className="text-2xl sm:text-3xl font-black tabular-nums text-amber-900 mt-1">
              {resumenOperativo.enLaboratorio}
            </p>
            <p className="text-xs font-semibold text-amber-700 mt-1">
              {resumenOperativo.listosEntrega} listo(s) para entrega
            </p>
          </button>

          <button
            type="button"
            onClick={() => navegar('pedidos_lista')}
            className="text-left bg-rose-50/70 hover:bg-rose-50 border border-rose-200 rounded-2xl p-4 transition"
          >
            <p className="text-xs font-bold text-rose-800 uppercase tracking-wide">Por cobrar</p>
            <p className="text-2xl sm:text-3xl font-black tabular-nums text-rose-900 mt-1">
              {resumenOperativo.porCobrar}
            </p>
            <p className="text-xs font-semibold text-rose-700 mt-1">pedidos con saldo</p>
          </button>
        </div>

        {/* 6 Accesos rapidos estilo Clarya */}
        <div>
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-400 mb-3">
            ¿Qué quieres hacer hoy?
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={() => (onVentaDirecta ? onVentaDirecta() : navegar('pedidos_lista'))}
              className="flex flex-col justify-between gap-2 p-3.5 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs sm:text-sm shadow-sm transition-all text-left"
            >
              <IconoPedidos className="w-4 h-4 text-teal-400" />
              <span>Venta rápida</span>
            </button>

            <button
              type="button"
              onClick={() => setModalPacienteRapido(true)}
              className="flex flex-col justify-between gap-2 p-3.5 rounded-2xl bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 font-bold text-xs sm:text-sm shadow-2xs transition-all text-left"
            >
              <IconoHistorial className="w-4 h-4 text-indigo-600" />
              <span>Paciente rápido</span>
            </button>

            <button
              type="button"
              onClick={() => navegar('pago_servicios')}
              className="flex flex-col justify-between gap-2 p-3.5 rounded-2xl bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 font-bold text-xs sm:text-sm shadow-2xs transition-all text-left"
            >
              <IconoPedidos className="w-4 h-4 text-emerald-600" />
              <span>Registrar pago</span>
            </button>

            <button
              type="button"
              onClick={() => navegar('agenda')}
              className="flex flex-col justify-between gap-2 p-3.5 rounded-2xl bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 font-bold text-xs sm:text-sm shadow-2xs transition-all text-left"
            >
              <IconoAgenda className="w-4 h-4 text-sky-600" />
              <span>Nueva cita</span>
            </button>

            <button
              type="button"
              onClick={() => navegar('ordenes_lab')}
              className="flex flex-col justify-between gap-2 p-3.5 rounded-2xl bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 font-bold text-xs sm:text-sm shadow-2xs transition-all text-left"
            >
              <IconoClinica className="w-4 h-4 text-amber-600" />
              <span>Orden laboratorio</span>
            </button>

            <button
              type="button"
              onClick={() => (onNuevaConsulta ? onNuevaConsulta() : navegar('nueva_medicion'))}
              className="flex flex-col justify-between gap-2 p-3.5 rounded-2xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-xs sm:text-sm shadow-sm transition-all text-left"
            >
              <IconoClinica className="w-4 h-4 text-white" />
              <span>Nuevo examen</span>
            </button>
          </div>
        </div>
      </div>

      {/* Ventas recientes y Citas de hoy lado a lado */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 sm:p-6">
          <div className="flex justify-between items-center mb-4">
            <div>
              <h3 className="font-black text-slate-900 text-base">Ventas recientes</h3>
              <p className="text-xs text-slate-500">Últimas operaciones registradas</p>
            </div>
            <button
              type="button"
              onClick={() => navegar('pedidos_lista')}
              className="text-xs font-bold text-teal-700 hover:text-teal-900"
            >
              Ver ventas →
            </button>
          </div>
          {resumenOperativo.recientes.length > 0 ? (
            <div className="divide-y divide-slate-100">
              {resumenOperativo.recientes.map((v, i) => {
                const saldo = calcularSaldo(safeNum(v?.venta), v?.descuento, safeNum(v?.abono));
                return (
                  <div key={v.pedido_id || v.id || i} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900 text-sm truncate">{safeString(v.nombre) || 'Cliente'}</p>
                      <p className="text-xs text-slate-500">
                        {safeString(v.fecha_venta || v.fecha).slice(0, 10)} • {safeString(v.estado) || 'En laboratorio'}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right">
                        <p className="font-black text-slate-900 text-sm tabular-nums">${safeNum(v.venta).toFixed(2)}</p>
                        <p className={`text-[11px] font-bold ${saldo > 0.01 ? 'text-rose-600' : 'text-emerald-700'}`}>
                          {saldo > 0.01 ? `Saldo: $${saldo.toFixed(2)}` : 'Finalizado'}
                        </p>
                      </div>
                      {onAbrirPedido && (
                        <button
                          type="button"
                          onClick={() => onAbrirPedido(v)}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold"
                        >
                          Abrir
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-sm text-slate-500 py-8 text-center">No hay ventas recientes registradas.</p>
          )}
        </div>

        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 sm:p-6">
          <div className="flex justify-between items-center mb-4">
            <div>
              <h3 className="font-black text-slate-900 text-base">Citas de hoy</h3>
              <p className="text-xs text-slate-500">Agenda actual del día ({hoy})</p>
            </div>
            <button
              type="button"
              onClick={() => navegar('agenda')}
              className="text-xs font-bold text-teal-700 hover:text-teal-900"
            >
              Ver agenda →
            </button>
          </div>

          {citasHoy.length > 0 ? (
            <div className="divide-y divide-slate-100">
              {citasHoy.slice(0, 5).map((c) => (
                <div key={c.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="px-2 py-1 rounded-lg bg-slate-900 text-white text-xs font-black tabular-nums shrink-0">
                      {c.hora}
                    </span>
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900 text-sm truncate">{c.paciente_nombre}</p>
                      <p className="text-xs text-slate-500 truncate">{c.motivo}</p>
                    </div>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-teal-50 text-teal-800 border border-teal-200 shrink-0">
                    {c.estado || 'Pendiente'}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-8 text-center space-y-2">
              <p className="text-sm text-slate-500 font-medium">No hay citas para hoy.</p>
              <button
                type="button"
                onClick={() => navegar('agenda')}
                className="px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold"
              >
                + Agendar cita
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Alertas de stock */}
      {alertasStock.length > 0 && (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 sm:p-6">
          <h3 className="font-black text-slate-900 text-base mb-3">Alertas de Stock Bajo</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {alertasStock.map((item) => (
              <div key={item.id} className="bg-red-50 border border-red-200 px-3 py-2.5 rounded-xl text-xs">
                <span className="font-black text-slate-900 block uppercase">{safeString(item.nombre_accesorio) || 'Accesorio sin nombre'}</span>
                <span className="text-slate-600 font-medium">{safeString(item.caracteristica)}</span>
                <span className="text-red-700 font-black block mt-1">Quedan: {item.stock}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Metas del Mes */}
      {(() => {
        const ingresosMes = safeNum(stats?.ingresosMes);
        const porcentaje = Math.min(100, Math.round((ingresosMes / Math.max(1, metaMensual)) * 100));
        const ahora = new Date();
        const diaActual = ahora.getDate();
        const diasMes = new Date(ahora.getFullYear(), ahora.getMonth() + 1, 0).getDate();
        const esperadoHoy = (metaMensual / diasMes) * diaActual;
        const proyeccion = diaActual > 0 ? (ingresosMes / diaActual) * diasMes : ingresosMes;
        const faltante = Math.max(0, metaMensual - ingresosMes);
        return (
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 sm:p-6 space-y-3">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
              <div>
                <h3 className="font-black text-slate-900 text-base">🎯 Meta de Ventas — {nombreDelMes()}</h3>
                <p className="text-xs text-slate-500 font-medium">
                  Día {diaActual} de {diasMes} • Esperado al día de hoy: <strong>${esperadoHoy.toFixed(0)}</strong> • Proyección de cierre: <strong>${proyeccion.toFixed(0)}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditandoMeta((v) => !v)}
                className="text-xs font-bold text-teal-700 hover:text-teal-900"
              >
                {editandoMeta ? 'Cancelar' : '✏️ Ajustar meta'}
              </button>
            </div>

            {editandoMeta && (
              <form onSubmit={guardarMetaMensual} className="flex flex-wrap gap-2 items-center bg-slate-50 p-3 rounded-xl border border-slate-200">
                <label htmlFor="meta-input" className="text-xs font-bold text-slate-700">Meta del mes ($):</label>
                <input
                  id="meta-input"
                  type="number"
                  min="100"
                  step="50"
                  value={metaInput}
                  onChange={(e) => setMetaInput(e.target.value)}
                  className="p-1.5 border border-slate-300 rounded-lg text-sm font-bold text-slate-900 w-32 bg-white"
                />
                <button type="submit" className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold">
                  Guardar
                </button>
              </form>
            )}

            <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden border border-slate-200">
              <div
                className={`h-full transition-all ${porcentaje >= 100 ? 'bg-emerald-600' : ingresosMes >= esperadoHoy ? 'bg-teal-600' : 'bg-amber-500'}`}
                style={{ width: `${porcentaje}%` }}
              />
            </div>

            <div className="flex flex-wrap justify-between text-xs font-bold text-slate-700">
              <span>Llevas: <strong className="text-slate-900">${ingresosMes.toFixed(2)}</strong> ({porcentaje}%)</span>
              <span>{faltante > 0 ? `Faltan $${faltante.toFixed(2)} para la meta de $${metaMensual.toFixed(0)}` : `🎉 ¡Meta de $${metaMensual.toFixed(0)} alcanzada!`}</span>
            </div>
          </div>
        );
      })()}

      {/* Analitica financiera y comercial */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 mb-5">
          <div>
            <h3 className="font-black text-slate-900 text-base sm:text-lg">Analítica Financiera y Comercial</h3>
            <p className="text-xs text-slate-500 font-medium">{metricasVisibles.titulo}</p>
          </div>
          <div className="flex bg-slate-100 p-1 rounded-xl border border-slate-200 self-start sm:self-auto">
            <button type="button" onClick={() => setPeriodo('mes')} className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${periodo === 'mes' ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}>Este Mes ({nombreCortoDelMes()})</button>
            <button type="button" onClick={() => setPeriodo('anio')} className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${periodo === 'anio' ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}>Este Año</button>
            <button type="button" onClick={() => setPeriodo('total')} className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${periodo === 'total' ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}>Histórico</button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6">
          <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
            <p className="text-xs font-bold text-slate-500 uppercase">Ventas Totales</p>
            <p className="text-2xl font-black tabular-nums text-teal-700 mt-1">${safeNum(metricasVisibles.ingresos).toFixed(2)}</p>
          </div>
          <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
            <p className="text-xs font-bold text-slate-500 uppercase">Dinero Cobrado</p>
            <p className="text-2xl font-black tabular-nums text-emerald-700 mt-1">${safeNum(metricasVisibles.cobrado).toFixed(2)}</p>
          </div>
          <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
            <p className="text-xs font-bold text-slate-500 uppercase">Por Cobrar</p>
            <p className="text-2xl font-black tabular-nums text-rose-600 mt-1">${safeNum(metricasVisibles.porCobrar).toFixed(2)}</p>
          </div>
          <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
            <p className="text-xs font-bold text-slate-500 uppercase">Consultas / Ventas</p>
            <p className="text-2xl font-black tabular-nums text-slate-900 mt-1">{metricasVisibles.consultas} <span className="text-sm font-bold text-slate-500">/ {metricasVisibles.vendidos} ped.</span></p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
          <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
            <h4 className="font-bold text-slate-900 mb-3 text-sm">👓 Top 5 Armazones</h4>
            {topArmazones.length > 0 ? (
              <ul className="space-y-2">
                {topArmazones.map((item, index) => (
                  <li key={index} className="flex justify-between items-center bg-white p-2 rounded-lg border border-slate-200 text-xs">
                    <span className="font-bold text-slate-800">{index + 1}. {item[0]}</span>
                    <span className="text-purple-800 font-black">{item[1]} ud.</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-slate-500 text-xs text-center py-4">Sin datos aún.</p>
            )}
          </div>

          <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
            <h4 className="font-bold text-slate-900 mb-3 text-sm">✨ Tratamientos Solicitados</h4>
            {topTratamientos.length > 0 ? (
              <ul className="space-y-2">
                {topTratamientos.map((item, index) => (
                  <li key={index} className="flex justify-between items-center bg-white p-2 rounded-lg border border-slate-200 text-xs">
                    <span className="font-bold text-slate-800">{item[0]}</span>
                    <span className="text-teal-800 font-black">{item[1]} ped.</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-slate-500 text-xs text-center py-4">Sin tratamientos registrados.</p>
            )}
          </div>

          <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
            <h4 className="font-bold text-slate-900 mb-3 text-sm">🔬 Tipos de Lente</h4>
            {topLentes.length > 0 ? (
              <ul className="space-y-2">
                {topLentes.map((item, index) => (
                  <li key={index} className="flex justify-between items-center bg-white p-2 rounded-lg border border-slate-200 text-xs">
                    <span className="font-bold text-slate-800">{item[0]}</span>
                    <span className="text-indigo-800 font-black">{item[1]} rec.</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-slate-500 text-xs text-center py-4">Sin datos de lentes aún.</p>
            )}
          </div>
        </div>
      </div>

      {/* Modal Captura Rapida de Paciente */}
      {modalPacienteRapido && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center z-50 p-4" onClick={(e) => e.target === e.currentTarget && setModalPacienteRapido(false)}>
          <form onSubmit={guardarPacienteRapido} className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md p-6 space-y-4">
            <div>
              <h3 className="font-black text-slate-900 text-lg">Captura rápida de paciente</h3>
              <p className="text-xs text-slate-500">Guarda el contacto al instante para agendar cita o generar venta sin llenar toda la historia clínica.</p>
            </div>
            <div>
              <label htmlFor="pac-rap-nombre" className="block text-xs font-bold text-slate-700 mb-1">Nombre completo *</label>
              <input id="pac-rap-nombre" type="text" value={pacRapidoNombre} onChange={(e) => setPacRapidoNombre(e.target.value)} placeholder="Ej. Carlos Andrade" className="w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 text-sm font-semibold text-slate-900" required />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="pac-rap-cedula" className="block text-xs font-bold text-slate-700 mb-1">Cédula</label>
                <input id="pac-rap-cedula" type="text" value={pacRapidoCedula} onChange={(e) => setPacRapidoCedula(e.target.value)} placeholder="17..." className="w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 text-sm text-slate-900" />
              </div>
              <div>
                <label htmlFor="pac-rap-tel" className="block text-xs font-bold text-slate-700 mb-1">Teléfono / WhatsApp</label>
                <input id="pac-rap-tel" type="tel" value={pacRapidoTel} onChange={(e) => setPacRapidoTel(e.target.value)} placeholder="099..." className="w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 text-sm text-slate-900" />
              </div>
            </div>
            <div>
              <label htmlFor="pac-rap-nac" className="block text-xs font-bold text-slate-700 mb-1">Fecha de nacimiento (opcional)</label>
              <input id="pac-rap-nac" type="date" value={pacRapidoNac} onChange={(e) => setPacRapidoNac(e.target.value)} className="w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 text-sm text-slate-900" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setModalPacienteRapido(false)} className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700">Cancelar</button>
              <button type="submit" className="px-5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold">Guardar paciente</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}