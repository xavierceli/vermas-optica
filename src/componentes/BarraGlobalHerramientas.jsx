import { useState, useEffect, useMemo } from 'react';
import { localDb, nowIso } from '../localDb';
import { hoyISO } from '../fichaClinica';
import { safeString } from '../utilidades';
import { esQueratometriaAlta } from '../reglas';
import { IconoBuscar } from './Iconos.jsx';

const KEY_TEMA_UI = 'vermas_tema_ui_v1';
const KEY_NOTIF_ATENDIDAS = 'vermas_notificaciones_atendidas_v1';

const TEMAS_UI = [
  { id: 'claro', nombre: 'Claro clásico', bg: '#f8fafc', texto: '#0f172a', acento: '#0f766e', swatch: '#ffffff', oscuro: false },
  { id: 'menta', nombre: 'Verde clínico', bg: '#f0fdf4', texto: '#064e3b', acento: '#047857', swatch: '#bbf7d0', oscuro: false },
  { id: 'cielo', nombre: 'Azul óptico', bg: '#f0f9ff', texto: '#0c4a6e', acento: '#0369a1', swatch: '#bae6fd', oscuro: false },
  { id: 'lavanda', nombre: 'Lavanda suave', bg: '#faf5ff', texto: '#3b0764', acento: '#6d28d9', swatch: '#e9d5ff', oscuro: false },
  { id: 'arena', nombre: 'Arena cálida', bg: '#fffbeb', texto: '#451a03', acento: '#b45309', swatch: '#fde68a', oscuro: false },
  { id: 'rosa', nombre: 'Rosa tenue', bg: '#fff1f2', texto: '#4c0519', acento: '#be123c', swatch: '#fecdd3', oscuro: false },
  { id: 'pizarra', nombre: 'Gris ejecutivo', bg: '#f1f5f9', texto: '#0f172a', acento: '#334155', swatch: '#cbd5e1', oscuro: false },
  { id: 'oscuro', nombre: 'Modo oscuro', bg: '#0f172a', texto: '#f8fafc', acento: '#14b8a6', swatch: '#0f172a', oscuro: true },
];

const INDICE_BUSQUEDA_APP = [
  { id: 'pacientes', titulo: 'Pacientes e Historial', ruta: 'Historial', vista: 'historial', desc: 'El expediente de cada paciente, sus compras y evolución clínica.', tags: 'paciente expediente historial ficha cedula' },
  { id: 'examenes', titulo: 'Exámenes del día', ruta: 'Exámenes y Pacientes › Exámenes del día', vista: 'examenes_dia', desc: 'Consultas del día, cola de espera, borradores e importación CSV.', tags: 'examen consulta refraccion hoy importar' },
  { id: 'clinica', titulo: 'Nueva medición clínica', ruta: 'Clínica', vista: 'nueva_medicion', desc: 'Registro de agudeza visual, refracción, queratometría y CIE-10.', tags: 'medicion graduacion lentes receta' },
  { id: 'agenda', titulo: 'Agenda de citas', ruta: 'Exámenes y Pacientes › Agenda', vista: 'agenda', desc: 'Las citas del día, la semana y el mes con recordatorio WhatsApp.', tags: 'cita agenda horario turno' },
  { id: 'pedidos', titulo: 'Pedidos y Ventas', ruta: 'Ventas y Taller › Pedidos', vista: 'pedidos_lista', desc: 'Ventas, abonos, saldos pendientes, recibos y garantías.', tags: 'venta pedido cobro abono factura garantia' },
  { id: 'ordenes_lab', titulo: 'Órdenes de laboratorio', ruta: 'Ventas y Taller › Órdenes lab', vista: 'ordenes_lab', desc: 'Los lentes que se mandan a hacer, medidas de montaje y avance.', tags: 'laboratorio taller orden montaje tinte' },
  { id: 'entregas', titulo: 'Seguimiento de entregas', ruta: 'Ventas y Taller › Entregas', vista: 'seguimiento_entregas', desc: 'En qué va cada pedido hasta entregarlo al cliente.', tags: 'entrega listo avisar cliente' },
  { id: 'caja', titulo: 'Caja diaria y cortes', ruta: 'Ventas y Taller › Caja', vista: 'caja', desc: 'Abrir y cerrar caja, cortes, entradas y salidas de efectivo.', tags: 'caja corte efectivo arqueo dinero' },
  { id: 'pago_servicios', titulo: 'Pago de servicios', ruta: 'Ventas y Taller › Pago de servicios', vista: 'pago_servicios', desc: 'Registro de luz, agua, internet, arriendo y gastos operativos.', tags: 'servicio gasto luz agua arriendo internet' },
  { id: 'inventario', titulo: 'Productos e Inventario', ruta: 'Catálogo › Inventario', vista: 'inventario', desc: 'El catálogo de armazones, accesorios y existencias.', tags: 'inventario armazon stock producto' },
  { id: 'tarifario', titulo: 'Tarifario y Combos', ruta: 'Catálogo › Tarifario', vista: 'precios', desc: 'Precios por rango dióptrico, tratamientos y combos.', tags: 'tarifario precio combo lente' },
  { id: 'optotipos', titulo: 'Optotipos y Pruebas visuales', ruta: 'Exámenes y Pacientes › Optotipos', vista: 'optotipos_pruebas', desc: 'Cartilla Snellen, Ishihara, Rejilla de Amsler y contraste.', tags: 'optotipo ishihara amsler contraste' },
  { id: 'dashboard', titulo: 'Analítica y Metas', ruta: 'Principal › Inicio', vista: 'dashboard', desc: 'Los indicadores de la sucursal y la meta mensual.', tags: 'meta analitica resumen ventas' },
];

export default function BarraGlobalHerramientas({
  historial = [],
  pedidos = [],
  onNavegar,
  onAbrirPedido,
  onCargarClinico,
}) {
  const hoy = hoyISO();

  // Buscador global Ctrl+K
  const [modalBuscador, setModalBuscador] = useState(false);
  const [terminoBusqueda, setTerminoBusqueda] = useState('');

  // Tema visual
  const [menuTema, setMenuTema] = useState(false);
  const [temaActivo, setTemaActivo] = useState('claro');

  // Notificaciones
  const [panelNotif, setPanelNotif] = useState(false);
  const [centroNotifAbierto, setCentroNotifAbierto] = useState(false);
  const [tabNotif, setTabNotif] = useState('todas'); // 'todas' | 'examenes' | 'citas' | 'laboratorio'
  const [filtroCentro, setFiltroCentro] = useState('por_atender'); // 'por_atender' | 'todas' | 'atendidas'
  const [atendidasIds, setAtendidasIds] = useState([]);
  const [citasCache, setCitasCache] = useState([]);

  const aplicarTemaDOM = (idTema) => {
    const t = TEMAS_UI.find((x) => x.id === idTema) || TEMAS_UI[0];
    if (typeof document !== 'undefined') {
      document.body.style.backgroundColor = t.bg;
      document.documentElement.dataset.temaVermas = t.id;
    }
  };

  useEffect(() => {
    let activo = true;
    Promise.all([
      localDb.meta.get(KEY_TEMA_UI),
      localDb.meta.get(KEY_NOTIF_ATENDIDAS),
      localDb.meta.get('agenda_citas_cache'),
    ])
      .then(([tRow, nRow, cRow]) => {
        if (!activo) return;
        if (tRow?.value) {
          setTemaActivo(tRow.value);
          aplicarTemaDOM(tRow.value);
        }
        if (Array.isArray(nRow?.value)) setAtendidasIds(nRow.value);
        if (Array.isArray(cRow?.value)) setCitasCache(cRow.value);
      })
      .catch(() => {});
    return () => {
      activo = false;
    };
  }, []);

  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setModalBuscador(true);
      } else if (e.key === 'Escape') {
        setModalBuscador(false);
        setMenuTema(false);
        setPanelNotif(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const seleccionarTema = async (idTema) => {
    setTemaActivo(idTema);
    aplicarTemaDOM(idTema);
    setMenuTema(false);
    await localDb.meta.put({ key: KEY_TEMA_UI, value: idTema, updatedAt: nowIso() }).catch(() => {});
  };

  const marcarNotifAtendida = async (idNotif) => {
    if (atendidasIds.includes(idNotif)) return;
    const siguientes = [...atendidasIds, idNotif];
    setAtendidasIds(siguientes);
    await localDb.meta.put({ key: KEY_NOTIF_ATENDIDAS, value: siguientes, updatedAt: nowIso() }).catch(() => {});
  };

  // Genera notificaciones reales a partir de clinica, citas y laboratorio
  const notificacionesReales = useMemo(() => {
    const lista = [];

    // 1. Alertas clinicas (Queratometrias altas > 47.00 D o notas de seguimiento)
    for (const h of (historial || []).slice(0, 60)) {
      if (!h || h.archived_at) continue;
      const kAlta =
        esQueratometriaAlta(h, 'k1_d_od') ||
        esQueratometriaAlta(h, 'k2_d_od') ||
        esQueratometriaAlta(h, 'k1_d_oi') ||
        esQueratometriaAlta(h, 'k2_d_oi');
      const notaClin = safeString(h.notas_clinicas).toLowerCase();
      const pruebaAlt = notaClin.includes('amsler') || notaClin.includes('contraste') || notaClin.includes('repetir');

      if (kAlta || pruebaAlt) {
        const id = `exam-${h.id || h.cedula}`;
        lista.push({
          id,
          categoria: 'examenes',
          requiereAccion: true,
          titulo: kAlta ? `Queratometría alta (>47.00 D): ${h.nombre}` : `Prueba clínica alterada: ${h.nombre}`,
          detalle: kAlta
            ? `OD K1:${h.k1_d_od || '-'} K2:${h.k2_d_od || '-'} • OI K1:${h.k1_d_oi || '-'} K2:${h.k2_d_oi || '-'}`
            : safeString(h.notas_clinicas),
          fecha: safeString(h.fecha).slice(0, 10),
          botonTexto: 'Ver examen',
          onAccion: () => onCargarClinico && onCargarClinico(h),
        });
      }
    }

    // 2. Citas de hoy pendientes o confirmadas
    for (const c of citasCache) {
      if (!c || c.estado === 'Cancelada' || c.estado === 'Atendida') continue;
      if (safeString(c.fecha) >= hoy) {
        const id = `cita-${c.id}`;
        lista.push({
          id,
          categoria: 'citas',
          requiereAccion: safeString(c.fecha) === hoy,
          titulo: `${safeString(c.fecha) === hoy ? 'Cita para hoy' : 'Próxima cita'}: ${c.paciente_nombre}`,
          detalle: `${c.fecha} a las ${c.hora} • ${c.motivo}`,
          fecha: c.fecha,
          botonTexto: 'Ver agenda',
          onAccion: () => onNavegar && onNavegar('agenda'),
        });
      }
    }

    // 3. Ordenes de laboratorio listas para entrega
    const vistosLab = new Set();
    for (const p of pedidos || []) {
      if (!p) continue;
      const pid = safeString(p.pedido_id || p.id).trim();
      if (!pid || vistosLab.has(pid)) continue;
      vistosLab.add(pid);
      const est = safeString(p.estado).trim();
      if (est === 'Listo para Entrega') {
        const id = `lab-${pid}`;
        lista.push({
          id,
          categoria: 'laboratorio',
          requiereAccion: true,
          titulo: `Orden lista en sucursal: ${p.nombre}`,
          detalle: `Armazón: ${p.codigo_armazon || 'Propio'} • Lista para avisar al paciente`,
          fecha: safeString(p.fecha_venta || p.fecha).slice(0, 10),
          botonTexto: 'Ver orden',
          onAccion: () => (onAbrirPedido ? onAbrirPedido(p) : onNavegar && onNavegar('ordenes_lab')),
        });
      }
    }

    return lista;
  }, [historial, citasCache, pedidos, hoy, onCargarClinico, onNavegar, onAbrirPedido]);

  const noAtendidas = useMemo(
    () => notificacionesReales.filter((n) => !atendidasIds.includes(n.id)),
    [notificacionesReales, atendidasIds]
  );

  const notificacionesFiltradasDropdown = useMemo(() => {
    if (tabNotif === 'todas') return noAtendidas;
    return noAtendidas.filter((n) => n.categoria === tabNotif);
  }, [noAtendidas, tabNotif]);

  const notificacionesFiltradasCentro = useMemo(() => {
    let base = notificacionesReales;
    if (filtroCentro === 'por_atender') {
      base = base.filter((n) => !atendidasIds.includes(n.id));
    } else if (filtroCentro === 'atendidas') {
      base = base.filter((n) => atendidasIds.includes(n.id));
    }
    if (tabNotif !== 'todas') {
      base = base.filter((n) => n.categoria === tabNotif);
    }
    return base;
  }, [notificacionesReales, filtroCentro, tabNotif, atendidasIds]);

  const resultadosBuscador = useMemo(() => {
    const q = safeString(terminoBusqueda).trim().toLowerCase();
    if (!q) return INDICE_BUSQUEDA_APP.slice(0, 7);
    return INDICE_BUSQUEDA_APP.filter(
      (item) =>
        item.titulo.toLowerCase().includes(q) ||
        item.desc.toLowerCase().includes(q) ||
        item.tags.includes(q)
    );
  }, [terminoBusqueda]);

  return (
    <>
      <div className="flex items-center gap-2">
        {/* Boton Buscador Global Ctrl+K */}
        <button
          type="button"
          onClick={() => {
            setTerminoBusqueda('');
            setModalBuscador(true);
          }}
          className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200/80 border border-slate-200 text-xs font-semibold text-slate-600 transition"
          title="Buscar cualquier módulo o configuración (Ctrl+K)"
        >
          <IconoBuscar className="w-3.5 h-3.5 text-slate-500" />
          <span className="hidden sm:inline">Buscar</span>
          <kbd className="hidden md:inline-block px-1.5 py-0.5 text-[10px] font-mono bg-white border border-slate-200 rounded text-slate-500">
            Ctrl K
          </kbd>
        </button>

        {/* Selector de Tema ("TU TEMA") */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setMenuTema((v) => !v);
              setPanelNotif(false);
            }}
            aria-label="Cambiar tema de color"
            title="Personalizar tema visual"
            className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold"
          >
            🎨
          </button>

          {menuTema && (
            <div className="absolute right-0 top-full mt-2 w-56 bg-white border border-slate-200 rounded-2xl shadow-xl z-50 p-3.5 space-y-2.5">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                Tu tema
              </p>
              <div className="grid grid-cols-4 gap-2">
                {TEMAS_UI.map((t) => {
                  const sel = temaActivo === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => seleccionarTema(t.id)}
                      title={t.nombre}
                      aria-label={`Tema ${t.nombre}`}
                      style={{ backgroundColor: t.swatch }}
                      className={`h-8 w-8 rounded-full border-2 flex items-center justify-center text-xs font-black transition ${
                        sel ? 'border-slate-900 scale-110 shadow-sm' : 'border-slate-300 hover:scale-105'
                      } ${t.oscuro ? 'text-white' : 'text-slate-900'}`}
                    >
                      {sel ? '✓' : ''}
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-slate-500 font-medium">
                Activo: <strong>{TEMAS_UI.find((x) => x.id === temaActivo)?.nombre || 'Claro clásico'}</strong>
              </p>
            </div>
          )}
        </div>

        {/* Campana de Notificaciones */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setPanelNotif((v) => !v);
              setMenuTema(false);
            }}
            aria-label="Abrir notificaciones"
            className="relative p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold"
          >
            <span>🔔</span>
            {noAtendidas.length > 0 && (
              <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center shadow-xs">
                {noAtendidas.length}
              </span>
            )}
          </button>

          {panelNotif && (
            <div className="absolute right-0 top-full mt-2 w-80 sm:w-96 bg-white border border-slate-200 rounded-2xl shadow-2xl z-50 overflow-hidden">
              <div className="p-3.5 border-b border-slate-100 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <strong className="text-sm font-black text-slate-900">Notificaciones</strong>
                  <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 text-[10px] font-black border border-rose-200">
                    {noAtendidas.length} por atender
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPanelNotif(false);
                    setCentroNotifAbierto(true);
                  }}
                  className="text-xs font-bold text-teal-700 hover:text-teal-900"
                >
                  Ver todo
                </button>
              </div>

              {/* Pestanas del dropdown */}
              <div className="flex gap-1 px-3 py-2 bg-slate-50 border-b border-slate-100 text-[11px] font-bold">
                {[
                  { id: 'todas', label: `Todas (${noAtendidas.length})` },
                  { id: 'examenes', label: `Exámenes (${noAtendidas.filter((n) => n.categoria === 'examenes').length})` },
                  { id: 'citas', label: `Citas (${noAtendidas.filter((n) => n.categoria === 'citas').length})` },
                  { id: 'laboratorio', label: `Lab (${noAtendidas.filter((n) => n.categoria === 'laboratorio').length})` },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTabNotif(t.id)}
                    className={`px-2 py-1 rounded-lg transition ${
                      tabNotif === t.id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-200/70'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                {notificacionesFiltradasDropdown.length === 0 ? (
                  <p className="p-6 text-center text-xs text-slate-500">
                    No tienes alertas pendientes en esta categoría.
                  </p>
                ) : (
                  notificacionesFiltradasDropdown.slice(0, 8).map((n) => (
                    <div key={n.id} className="p-3.5 space-y-2 hover:bg-slate-50/70">
                      <div className="flex justify-between items-start gap-2">
                        <p className="text-xs font-black text-slate-900">{n.titulo}</p>
                        {n.requiereAccion && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[9px] font-extrabold uppercase shrink-0">
                            Requiere acción
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-600 line-clamp-2">{n.detalle}</p>
                      <div className="flex items-center justify-between pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            marcarNotifAtendida(n.id);
                            setPanelNotif(false);
                            n.onAccion();
                          }}
                          className="px-3 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-bold"
                        >
                          {n.botonTexto}
                        </button>
                        <button
                          type="button"
                          onClick={() => marcarNotifAtendida(n.id)}
                          className="text-[11px] font-semibold text-slate-400 hover:text-slate-700"
                        >
                          Marcar atendida
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Modal Buscador Global Ctrl+K */}
      {modalBuscador && (
        <div
          className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-start justify-center z-50 p-4 pt-16 sm:pt-24"
          onClick={(e) => e.target === e.currentTarget && setModalBuscador(false)}
        >
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-xl overflow-hidden">
            <div className="p-3.5 border-b border-slate-200 flex items-center gap-2.5">
              <IconoBuscar className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                type="text"
                autoFocus
                value={terminoBusqueda}
                onChange={(e) => setTerminoBusqueda(e.target.value)}
                placeholder="¿Qué buscas? Ej: pacientes, caja, laboratorio, inventario, garantía..."
                className="flex-1 text-sm font-medium text-slate-900 outline-none bg-transparent focus:ring-2 focus:ring-teal-600 focus:ring-offset-2 focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2"
              />
              <button
                type="button"
                onClick={() => setModalBuscador(false)}
                className="text-xs font-bold text-slate-400 hover:text-slate-700 px-2 py-1"
              >
                ESC
              </button>
            </div>

            <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
              {resultadosBuscador.length === 0 ? (
                <p className="p-6 text-center text-xs text-slate-500">
                  No se encontraron secciones que coincidan con «{terminoBusqueda}».
                </p>
              ) : (
                resultadosBuscador.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setModalBuscador(false);
                      if (typeof onNavegar === 'function') onNavegar(item.vista);
                    }}
                    className="w-full text-left px-4 py-3 hover:bg-slate-50 flex items-center justify-between gap-3 transition"
                  >
                    <div>
                      <p className="text-xs sm:text-sm font-black text-slate-900">{item.titulo}</p>
                      <p className="text-[11px] font-semibold text-teal-700">{item.ruta}</p>
                      <p className="text-xs text-slate-500 mt-0.5">{item.desc}</p>
                    </div>
                    <span className="text-slate-400 font-black text-sm">›</span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal / Vista completa Centro de Notificaciones */}
      {centroNotifAbierto && (
        <div
          className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center z-50 p-4 overflow-y-auto"
          onClick={(e) => e.target === e.currentTarget && setCentroNotifAbierto(false)}
        >
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl p-6 space-y-5 my-auto max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-start gap-3">
              <div>
                <h3 className="text-xl font-black text-slate-900">Centro de notificaciones</h3>
                <p className="text-xs text-slate-500">
                  Lo que atiendes en la campana queda archivado aquí en el historial.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCentroNotifAbierto(false)}
                className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-700"
              >
                Cerrar
              </button>
            </div>

            {/* 3 KPIs del Centro de Notificaciones */}
            <div className="grid grid-cols-3 gap-3">
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                <p className="text-[11px] font-bold text-slate-500 uppercase">Por atender</p>
                <p className="text-2xl font-black text-slate-900">{noAtendidas.length}</p>
              </div>
              <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200">
                <p className="text-[11px] font-bold text-amber-800 uppercase">Requieren acción</p>
                <p className="text-2xl font-black text-amber-900">
                  {noAtendidas.filter((n) => n.requiereAccion).length}
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200">
                <p className="text-[11px] font-bold text-emerald-800 uppercase">Atendidas</p>
                <p className="text-2xl font-black text-emerald-900">{atendidasIds.length}</p>
              </div>
            </div>

            {/* Filtros */}
            <div className="flex flex-wrap justify-between gap-2 border-b border-slate-100 pb-3">
              <div className="flex gap-1.5">
                {[
                  { id: 'por_atender', label: `Por atender (${noAtendidas.length})` },
                  { id: 'todas', label: `Todas (${notificacionesReales.length})` },
                  { id: 'atendidas', label: `Atendidas (${atendidasIds.length})` },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFiltroCentro(f.id)}
                    className={`px-3 py-1 rounded-xl text-xs font-bold border ${
                      filtroCentro === f.id
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-600 border-slate-200'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2.5">
              {notificacionesFiltradasCentro.length === 0 ? (
                <p className="py-10 text-center text-sm text-slate-500">
                  No hay notificaciones en esta vista.
                </p>
              ) : (
                notificacionesFiltradasCentro.map((n) => (
                  <div
                    key={n.id}
                    className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <strong className="text-sm text-slate-900">{n.titulo}</strong>
                        {n.requiereAccion && (
                          <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-extrabold uppercase">
                            Requiere acción
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-600">{n.detalle}</p>
                      <p className="text-[11px] text-slate-400">{n.fecha}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        marcarNotifAtendida(n.id);
                        setCentroNotifAbierto(false);
                        n.onAccion();
                      }}
                      className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shrink-0"
                    >
                      {n.botonTexto}
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}