import { useState, useEffect, useMemo } from 'react';
import { cambiarEstadoVentaLocal } from './localRepository';
import { sincronizarAhora } from './syncEngine';
import { safeNum, safeString } from './utilidades';
import { calcularTotal, calcularSaldo } from './reglas';
import { hoyISO } from './fichaClinica';
import { mostrarAviso } from './avisos';
import { IconoImprimir } from './componentes/Iconos.jsx';
import {
  obtenerMapaMontajeOrdenes,
  guardarMontajeOrdenRemoto,
} from './servicios/serviciosBloque2';

const PASOS_ENTREGA = ['Registrado', 'Enviado', 'En taller', 'Listo', 'Entregado'];

function calcularIndicePaso(estadoRaw) {
  const e = safeString(estadoRaw).toLowerCase();
  if (e === 'entregado') return 4;
  if (e.includes('listo')) return 3;
  if (e.includes('laboratorio') || e.includes('proceso')) return 2;
  if (e.includes('enviado')) return 1;
  return 0;
}

export default function SeguimientoEntregas({
  pedidos = [],
  abrirPedido,
  imprimirOrdenTrabajo,
  refrescarDatos,
}) {
  const [tabEntrega, setTabEntrega] = useState('por_entregar');
  const [busqueda, setBusqueda] = useState('');
  const [filtroTipoLente, setFiltroTipoLente] = useState('todos');
  const [ordenarPor, setOrdenarPor] = useState('recientes');
  const [seleccionadoId, setSeleccionadoId] = useState(null);

  const [mapaMontaje, setMapaMontaje] = useState({});
  const [modalLentes, setModalLentes] = useState(false);
  const [modalEntregar, setModalEntregar] = useState(false);

  const [checkFolioVenta, setCheckFolioVenta] = useState(false);
  const [checkFolioLab, setCheckFolioLab] = useState(false);
  const [procesandoEntrega, setProcesandoEntrega] = useState(false);

  const [formMontaje, setFormMontaje] = useState({
    laboratorio_nombre: 'Laboratorio Interno',
    vision_tipo: 'Visión lejana',
    horizontal_mm: '',
    vertical_mm: '',
    puente_mm: '',
    diagonal_mm: '',
    altura_pupilar_mm: '',
    distancia_vertice_mm: '',
    angulo_pantoscopico: '',
    angulo_panoramico: '',
    tinte_color: '',
    fecha_entrega_sugerida: '',
  });

  useEffect(() => {
    let activo = true;
    obtenerMapaMontajeOrdenes()
      .then((mapa) => {
        if (activo && mapa) setMapaMontaje(mapa);
      })
      .catch(() => {});
    return () => {
      activo = false;
    };
  }, []);

  const ordenesActivas = useMemo(() => {
    const lista = Array.isArray(pedidos) ? pedidos : [];
    const vistos = new Set();
    const hoy = hoyISO();
    const hace30Dias = new Date();
    hace30Dias.setDate(hace30Dias.getDate() - 30);
    const limite30 = hace30Dias.toISOString().slice(0, 10);

    const salida = [];
    for (const p of lista) {
      if (!p) continue;
      const id = safeString(p.pedido_id || p.id).trim();
      if (!id || vistos.has(id)) continue;
      vistos.add(id);

      const est = safeString(p.estado).trim();
      if (est.toLowerCase() === 'anulado' || est === '' || est === 'Ninguno') continue;

      const esEntregado = est === 'Entregado';
      const fechaVenta = safeString(p.fecha_venta || p.fecha || hoy).slice(0, 10);
      if (tabEntrega === 'por_entregar' && esEntregado) continue;
      if (tabEntrega === 'entregados' && (!esEntregado || fechaVenta < limite30)) continue;

      const tipoLenteLow = `${safeString(p.tipo_lente)} ${safeString(p.material_lente)}`.toLowerCase();
      const esContacto = tipoLenteLow.includes('contacto') || tipoLenteLow.includes('lc');
      if (filtroTipoLente === 'oftalmicos' && esContacto) continue;
      if (filtroTipoLente === 'contacto' && !esContacto) continue;

      const textoBusqueda = `${safeString(p.nombre)} ${safeString(p.cedula)} ${safeString(p.codigo_armazon)} ${id}`.toLowerCase();
      if (busqueda.trim() && !textoBusqueda.includes(busqueda.trim().toLowerCase())) continue;

      const tieneVentaExplicita = p.venta !== undefined && p.venta !== null && safeString(p.venta).trim() !== '';
      const bruto = tieneVentaExplicita ? p.venta : (p.total ?? p.precio_total ?? 0);
      const total = calcularTotal(bruto, p.descuento || 0);
      const abonado = safeNum(p.abono ?? p.pagado);
      const saldo = calcularSaldo(bruto, p.descuento || 0, abonado);
      const detalleMontaje = mapaMontaje[id] || {};

      salida.push({
        ...p,
        _id: id,
        _fechaVenta: fechaVenta,
        _paso: calcularIndicePaso(est),
        _total: total,
        _abonado: abonado,
        _saldo: saldo,
        _montaje: detalleMontaje,
        _codigoVenta: `VTA-${id.slice(0, 6).toUpperCase()}`,
        _codigoLab: `LAB-${id.slice(0, 6).toUpperCase()}`,
      });
    }

    if (ordenarPor === 'entrega') {
      salida.sort((a, b) =>
        safeString(a._montaje?.fecha_entrega_sugerida || a._fechaVenta).localeCompare(
          safeString(b._montaje?.fecha_entrega_sugerida || b._fechaVenta)
        )
      );
    } else if (ordenarPor === 'alfabetico') {
      salida.sort((a, b) => safeString(a.nombre).localeCompare(safeString(b.nombre)));
    }

    return salida;
  }, [pedidos, tabEntrega, filtroTipoLente, busqueda, ordenarPor, mapaMontaje]);

  const ordenSeleccionada = useMemo(() => {
    if (ordenesActivas.length === 0) return null;
    return ordenesActivas.find((o) => o._id === seleccionadoId) || ordenesActivas[0];
  }, [ordenesActivas, seleccionadoId]);

  const abrirModalLentes = () => {
    if (!ordenSeleccionada) return;
    const m = ordenSeleccionada._montaje || {};
    setFormMontaje({
      laboratorio_nombre: m.laboratorio_nombre || 'Laboratorio Interno',
      vision_tipo: m.vision_tipo || safeString(ordenSeleccionada.tipo_lente) || 'Visión lejana',
      horizontal_mm: m.horizontal_mm || '',
      vertical_mm: m.vertical_mm || '',
      puente_mm: m.puente_mm || '',
      diagonal_mm: m.diagonal_mm || '',
      altura_pupilar_mm: m.altura_pupilar_mm || '',
      distancia_vertice_mm: m.distancia_vertice_mm || '',
      angulo_pantoscopico: m.angulo_pantoscopico || '',
      angulo_panoramico: m.angulo_panoramico || '',
      tinte_color: m.tinte_color || '',
      fecha_entrega_sugerida: m.fecha_entrega_sugerida || '',
    });
    setModalLentes(true);
  };

  const guardarFichaMontaje = async (e) => {
    e.preventDefault();
    if (!ordenSeleccionada) return;
    const payload = {
      pedido_id: ordenSeleccionada._id,
      ...formMontaje,
    };
    setMapaMontaje((prev) => ({ ...prev, [ordenSeleccionada._id]: payload }));
    try {
      await guardarMontajeOrdenRemoto(payload);
      mostrarAviso('Ficha técnica de lentes y montaje guardada.', 'success');
    } catch {
      mostrarAviso('Ficha guardada localmente (se sincronizará al tener red).', 'info');
    }
    setModalLentes(false);
  };

  const abrirConfirmacionEntrega = () => {
    setCheckFolioVenta(false);
    setCheckFolioLab(false);
    setModalEntregar(true);
  };

  const confirmarEntregaCliente = async () => {
    if (!ordenSeleccionada) return;
    if (!checkFolioVenta || !checkFolioLab) {
      return mostrarAviso('Marca ambos folios físicos antes de confirmar la entrega.', 'warning');
    }
    setProcesandoEntrega(true);
    try {
      await cambiarEstadoVentaLocal({
        saleId: ordenSeleccionada._id,
        estado: 'Entregado',
      });
      if (typeof refrescarDatos === 'function') {
        await refrescarDatos({ sync: false });
      }
      void sincronizarAhora({ pull: false });
      mostrarAviso(`Trabajo entregado a ${safeString(ordenSeleccionada.nombre)}.`, 'success');
      setModalEntregar(false);
    } catch (err) {
      mostrarAviso('Error al registrar entrega: ' + (err?.message || 'Error'), 'error');
    } finally {
      setProcesandoEntrega(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Cabecera */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          <div>
            <h2 className="text-xl sm:text-2xl font-black text-slate-900">Seguimiento de Entregas</h2>
            <p className="text-xs sm:text-sm text-slate-500 font-medium mt-0.5">
              Control de mostrador: trabajos listos para entregar, medidas de montaje y verificación de folios.
            </p>
          </div>
          <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200">
            <button
              type="button"
              onClick={() => setTabEntrega('por_entregar')}
              className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-bold transition ${
                tabEntrega === 'por_entregar' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
              }`}
            >
              Por entregar
            </button>
            <button
              type="button"
              onClick={() => setTabEntrega('entregados')}
              className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-bold transition ${
                tabEntrega === 'entregados' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
              }`}
            >
              Entregados (30 días)
            </button>
          </div>
        </div>

        <div className="flex flex-col lg:flex-row gap-2.5 pt-2 border-t border-slate-100">
          <input
            type="text"
            aria-label="Buscar entrega por paciente o código"
            placeholder="Buscar paciente, cédula, armazón o código…"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            className="flex-1 px-3.5 py-2 border border-slate-300 rounded-xl bg-slate-50 focus:bg-white text-sm text-slate-900 outline-none focus:ring-2 focus:ring-teal-500"
          />
          <select
            aria-label="Filtrar por tipo de lente"
            value={filtroTipoLente}
            onChange={(e) => setFiltroTipoLente(e.target.value)}
            className="px-3.5 py-2 border border-slate-300 rounded-xl bg-white text-xs sm:text-sm font-bold text-slate-700"
          >
            <option value="todos">Tipo: Todos los lentes</option>
            <option value="oftalmicos">Oftálmicos</option>
            <option value="contacto">De contacto</option>
          </select>
          <select
            aria-label="Ordenar entregas"
            value={ordenarPor}
            onChange={(e) => setOrdenarPor(e.target.value)}
            className="px-3.5 py-2 border border-slate-300 rounded-xl bg-white text-xs sm:text-sm font-bold text-slate-700"
          >
            <option value="recientes">Orden: Más recientes</option>
            <option value="entrega">Por fecha de entrega</option>
            <option value="alfabetico">Por nombre del paciente</option>
          </select>
        </div>
      </div>

      {/* Vista Maestro-Detalle */}
      {ordenesActivas.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500 font-medium">
          No hay trabajos en esta pestaña con los filtros actuales.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Columna Izquierda: Lista */}
          <div className="lg:col-span-5 space-y-2.5">
            {ordenesActivas.map((item) => {
              const activo = ordenSeleccionada?._id === item._id;
              return (
                <button
                  key={item._id}
                  type="button"
                  onClick={() => setSeleccionadoId(item._id)}
                  className={`w-full text-left rounded-2xl border p-4 transition ${
                    activo
                      ? 'bg-teal-50/50 border-teal-600 shadow-2xs'
                      : 'bg-white border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex justify-between items-start gap-2">
                    <div>
                      <p className="font-black text-slate-900 text-sm">{safeString(item.nombre) || 'Paciente'}</p>
                      <p className="text-[11px] font-semibold text-slate-500 mt-0.5">
                        {item._codigoVenta} • {item._codigoLab} • {item._fechaVenta}
                      </p>
                    </div>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${
                      item.estado === 'Entregado'
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : item.estado === 'Listo para Entrega'
                        ? 'bg-blue-50 text-blue-800 border-blue-200'
                        : 'bg-amber-50 text-amber-800 border-amber-200'
                    }`}>
                      {item.estado}
                    </span>
                  </div>

                  {/* Barra de 5 segmentos */}
                  <div className="grid grid-cols-5 gap-1 mt-3">
                    {PASOS_ENTREGA.map((paso, idx) => (
                      <div key={paso} className="space-y-1">
                        <div className={`h-1.5 rounded-full ${idx <= item._paso ? 'bg-emerald-500' : 'bg-slate-200'}`} />
                      </div>
                    ))}
                  </div>
                  <div className="flex justify-between items-center mt-2 text-[11px]">
                    <span className="text-slate-500">{item.codigo_armazon || item.tipo_lente || 'Trabajo óptico'}</span>
                    {item._saldo > 0 ? (
                      <span className="font-black text-amber-700 tabular-nums">Saldo: ${item._saldo.toFixed(2)}</span>
                    ) : (
                      <span className="font-bold text-emerald-700">Pagado</span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Columna Derecha: Panel QUÉ ESPERA */}
          {ordenSeleccionada && (
            <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-5 shadow-2xs">
              <div className="flex flex-wrap justify-between items-start gap-3 border-b border-slate-100 pb-4">
                <div>
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-teal-700">
                    QUÉ ESPERA EL PACIENTE
                  </span>
                  <h3 className="text-xl font-black text-slate-900 mt-0.5">
                    {safeString(ordenSeleccionada.nombre)}
                  </h3>
                  <p className="text-xs text-slate-500 font-medium">
                    Orden {ordenSeleccionada._codigoLab} • Venta {ordenSeleccionada._codigoVenta} • Fecha venta: {ordenSeleccionada._fechaVenta}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={abrirModalLentes}
                    className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold"
                  >
                    👓 Ver / Editar lentes
                  </button>
                  {typeof imprimirOrdenTrabajo === 'function' && (
                    <button
                      type="button"
                      onClick={() => imprimirOrdenTrabajo(ordenSeleccionada)}
                      className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold inline-flex items-center gap-1"
                    >
                      <IconoImprimir className="w-3.5 h-3.5" />
                      <span>Imprimir orden</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Tabla de Graduación */}
              <div className="space-y-2">
                <p className="text-xs font-extrabold uppercase tracking-wider text-slate-400">Graduación solicitada</p>
                <div className="overflow-x-auto border border-slate-200 rounded-xl">
                  <table className="w-full text-left text-xs tabular-nums">
                    <thead className="bg-slate-50 text-slate-500 uppercase border-b border-slate-200">
                      <tr>
                        <th className="py-2 px-3">Ojo</th>
                        <th className="py-2 px-3">Esfera</th>
                        <th className="py-2 px-3">Cilindro</th>
                        <th className="py-2 px-3">Eje</th>
                        <th className="py-2 px-3">Adición</th>
                        <th className="py-2 px-3">DIP</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-bold text-slate-900">
                      <tr>
                        <td className="py-2 px-3 text-teal-800">OD</td>
                        <td className="py-2 px-3">{safeString(ordenSeleccionada.od_esfera || ordenSeleccionada.esfera_od || '0.00')}</td>
                        <td className="py-2 px-3">{safeString(ordenSeleccionada.od_cilindro || ordenSeleccionada.cilindro_od || '0.00')}</td>
                        <td className="py-2 px-3">{safeString(ordenSeleccionada.od_eje || ordenSeleccionada.eje_od || '—')}</td>
                        <td className="py-2 px-3">{safeString(ordenSeleccionada.od_adicion || ordenSeleccionada.adicion_od || '—')}</td>
                        <td className="py-2 px-3">{safeString(ordenSeleccionada.dnp_od || ordenSeleccionada.dip || '—')}</td>
                      </tr>
                      <tr>
                        <td className="py-2 px-3 text-indigo-800">OI</td>
                        <td className="py-2 px-3">{safeString(ordenSeleccionada.oi_esfera || ordenSeleccionada.esfera_oi || '0.00')}</td>
                        <td className="py-2 px-3">{safeString(ordenSeleccionada.oi_cilindro || ordenSeleccionada.cilindro_oi || '0.00')}</td>
                        <td className="py-2 px-3">{safeString(ordenSeleccionada.oi_eje || ordenSeleccionada.eje_oi || '—')}</td>
                        <td className="py-2 px-3">{safeString(ordenSeleccionada.oi_adicion || ordenSeleccionada.adicion_oi || '—')}</td>
                        <td className="py-2 px-3">{safeString(ordenSeleccionada.dnp_oi || ordenSeleccionada.dip || '—')}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Resumen técnico */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                <div className="bg-slate-50 rounded-xl p-3 border border-slate-200/70">
                  <span className="text-slate-500 block">Visión / Tipo</span>
                  <strong className="text-slate-900">{ordenSeleccionada._montaje?.vision_tipo || ordenSeleccionada.tipo_lente || 'Oftálmico'}</strong>
                </div>
                <div className="bg-slate-50 rounded-xl p-3 border border-slate-200/70">
                  <span className="text-slate-500 block">Material / Mica</span>
                  <strong className="text-slate-900">{safeString(ordenSeleccionada.material_lente) || 'Estándar'}</strong>
                </div>
                <div className="bg-slate-50 rounded-xl p-3 border border-slate-200/70">
                  <span className="text-slate-500 block">Armazón</span>
                  <strong className="text-slate-900">{safeString(ordenSeleccionada.codigo_armazon) || 'Armazón del cliente'}</strong>
                </div>
                <div className="bg-slate-50 rounded-xl p-3 border border-slate-200/70">
                  <span className="text-slate-500 block">Laboratorio</span>
                  <strong className="text-slate-900">{ordenSeleccionada._montaje?.laboratorio_nombre || 'Laboratorio Interno'}</strong>
                </div>
                <div className="bg-slate-50 rounded-xl p-3 border border-slate-200/70">
                  <span className="text-slate-500 block">Entrega sugerida</span>
                  <strong className="text-slate-900">{ordenSeleccionada._montaje?.fecha_entrega_sugerida || 'Por confirmar'}</strong>
                </div>
                <div className="bg-slate-50 rounded-xl p-3 border border-slate-200/70">
                  <span className="text-slate-500 block">Saldo pendiente</span>
                  <strong className={ordenSeleccionada._saldo > 0 ? 'text-amber-700' : 'text-emerald-700'}>
                    ${ordenSeleccionada._saldo.toFixed(2)}
                  </strong>
                </div>
              </div>

              {/* Acciones de entrega */}
              {ordenSeleccionada.estado !== 'Entregado' && (
                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                  {ordenSeleccionada._saldo > 0 ? (
                    <div className="flex flex-wrap items-center justify-between w-full gap-3 bg-amber-50 border border-amber-200 rounded-xl p-3.5">
                      <p className="text-xs text-amber-900 font-semibold">
                        Esta venta tiene un saldo pendiente de <strong>${ordenSeleccionada._saldo.toFixed(2)}</strong>. Registra el abono antes o al entregar.
                      </p>
                      <div className="flex gap-2">
                        {typeof abrirPedido === 'function' && (
                          <button
                            type="button"
                            onClick={() => abrirPedido(ordenSeleccionada)}
                            className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold"
                          >
                            Cobrar saldo en venta
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={abrirConfirmacionEntrega}
                          className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold"
                        >
                          Entregar al cliente
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex justify-end w-full">
                      <button
                        type="button"
                        onClick={abrirConfirmacionEntrega}
                        className="px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-black shadow-sm"
                      >
                        ✓ Entregar al cliente
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Modal Lentes de la orden (Medidas de armazón y montaje) */}
      {modalLentes && ordenSeleccionada && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center z-50 p-4" onClick={(e) => e.target === e.currentTarget && setModalLentes(false)}>
          <form onSubmit={guardarFichaMontaje} className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-xl p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div>
              <h3 className="font-black text-slate-900 text-lg">Lentes de la orden — {ordenSeleccionada._codigoLab}</h3>
              <p className="text-xs text-slate-500">Parámetros técnicos de armazón, montaje y entrega sugerida.</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Laboratorio</label>
                <input type="text" value={formMontaje.laboratorio_nombre} onChange={(e) => setFormMontaje({ ...formMontaje, laboratorio_nombre: e.target.value })} className="w-full p-2 border border-slate-300 rounded-xl text-sm" />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Tipo de visión</label>
                <input type="text" value={formMontaje.vision_tipo} onChange={(e) => setFormMontaje({ ...formMontaje, vision_tipo: e.target.value })} className="w-full p-2 border border-slate-300 rounded-xl text-sm" />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Entrega sugerida</label>
                <input type="date" value={formMontaje.fecha_entrega_sugerida} onChange={(e) => setFormMontaje({ ...formMontaje, fecha_entrega_sugerida: e.target.value })} className="w-full p-2 border border-slate-300 rounded-xl text-sm" />
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100">
              <p className="text-xs font-extrabold uppercase text-slate-400 mb-2">Medidas del armazón (mm)</p>
              <div className="grid grid-cols-4 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Horizontal</label>
                  <input type="text" value={formMontaje.horizontal_mm} onChange={(e) => setFormMontaje({ ...formMontaje, horizontal_mm: e.target.value })} placeholder="52" className="w-full p-2 border border-slate-300 rounded-xl text-sm" />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Vertical</label>
                  <input type="text" value={formMontaje.vertical_mm} onChange={(e) => setFormMontaje({ ...formMontaje, vertical_mm: e.target.value })} placeholder="38" className="w-full p-2 border border-slate-300 rounded-xl text-sm" />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Puente</label>
                  <input type="text" value={formMontaje.puente_mm} onChange={(e) => setFormMontaje({ ...formMontaje, puente_mm: e.target.value })} placeholder="18" className="w-full p-2 border border-slate-300 rounded-xl text-sm" />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Diagonal</label>
                  <input type="text" value={formMontaje.diagonal_mm} onChange={(e) => setFormMontaje({ ...formMontaje, diagonal_mm: e.target.value })} placeholder="55" className="w-full p-2 border border-slate-300 rounded-xl text-sm" />
                </div>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100">
              <p className="text-xs font-extrabold uppercase text-slate-400 mb-2">Parámetros de montaje</p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Altura pupilar</label>
                  <input type="text" value={formMontaje.altura_pupilar_mm} onChange={(e) => setFormMontaje({ ...formMontaje, altura_pupilar_mm: e.target.value })} placeholder="20 mm" className="w-full p-2 border border-slate-300 rounded-xl text-sm" />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Dist. vértice</label>
                  <input type="text" value={formMontaje.distancia_vertice_mm} onChange={(e) => setFormMontaje({ ...formMontaje, distancia_vertice_mm: e.target.value })} placeholder="12 mm" className="w-full p-2 border border-slate-300 rounded-xl text-sm" />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Áng. pantoscópico</label>
                  <input type="text" value={formMontaje.angulo_pantoscopico} onChange={(e) => setFormMontaje({ ...formMontaje, angulo_pantoscopico: e.target.value })} placeholder="8°" className="w-full p-2 border border-slate-300 rounded-xl text-sm" />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Áng. panorámico</label>
                  <input type="text" value={formMontaje.angulo_panoramico} onChange={(e) => setFormMontaje({ ...formMontaje, angulo_panoramico: e.target.value })} placeholder="5°" className="w-full p-2 border border-slate-300 rounded-xl text-sm" />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setModalLentes(false)} className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700">Cerrar</button>
              <button type="submit" className="px-5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold">Guardar ficha técnica</button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Doble Verificación de Folios antes de Entregar */}
      {modalEntregar && ordenSeleccionada && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center z-50 p-4" onClick={(e) => e.target === e.currentTarget && setModalEntregar(false)}>
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md p-6 space-y-4">
            <h3 className="font-black text-slate-900 text-lg">Confirmar entrega al paciente</h3>
            <p className="text-xs text-slate-600">
              Verifica físicamente que los folios del sobre y del recibo coincidan antes de entregar los lentes a <strong>{safeString(ordenSeleccionada.nombre)}</strong>:
            </p>
            <div className="space-y-2.5">
              <label className="flex items-center gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer">
                <input
                  type="checkbox"
                  checked={checkFolioVenta}
                  onChange={(e) => setCheckFolioVenta(e.target.checked)}
                  className="h-4 w-4 accent-teal-700"
                />
                <span className="text-xs font-bold text-slate-800">
                  Folio de venta verificado ({ordenSeleccionada._codigoVenta})
                </span>
              </label>
              <label className="flex items-center gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer">
                <input
                  type="checkbox"
                  checked={checkFolioLab}
                  onChange={(e) => setCheckFolioLab(e.target.checked)}
                  className="h-4 w-4 accent-teal-700"
                />
                <span className="text-xs font-bold text-slate-800">
                  Folio de laboratorio verificado ({ordenSeleccionada._codigoLab})
                </span>
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setModalEntregar(false)} className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700">Cancelar</button>
              <button
                type="button"
                disabled={procesandoEntrega || !checkFolioVenta || !checkFolioLab}
                onClick={confirmarEntregaCliente}
                className="px-5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-black disabled:opacity-50"
              >
                {procesandoEntrega ? 'Registrando…' : 'Confirmar entrega'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}