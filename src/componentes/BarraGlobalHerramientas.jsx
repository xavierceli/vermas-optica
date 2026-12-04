import { useState, useEffect, useMemo } from 'react';
import { localDb, nowIso } from '../localDb';
import { hoyISO } from '../fichaClinica';
import { safeString } from '../utilidades';
import { esQueratometriaAlta } from '../reglas';

const KEY_TEMA_UI = 'vermas_tema_ui_v1';
const KEY_NOTIF_ATENDIDAS = 'vermas_notificaciones_atendidas_v1';
const STYLE_ID_TEMA = 'vermas-tema-dinamico';

const TEMAS_UI = [
  { id: 'claro', nombre: 'Claro clásico', bg: '#f8fafc', card: '#ffffff', text: '#0f172a', muted: '#64748b', border: '#e2e8f0', accent: '#0f766e', swatch: '#ffffff', oscuro: false },
  { id: 'menta', nombre: 'Verde clínico', bg: '#ecfdf5', card: '#ffffff', text: '#064e3b', muted: '#047857', border: '#a7f3d0', accent: '#059669', swatch: '#6ee7b7', oscuro: false },
  { id: 'cielo', nombre: 'Azul óptico', bg: '#f0f9ff', card: '#ffffff', text: '#0c4a6e', muted: '#0369a1', border: '#bae6fd', accent: '#0284c7', swatch: '#7dd3fc', oscuro: false },
  { id: 'lavanda', nombre: 'Lavanda suave', bg: '#f5f3ff', card: '#ffffff', text: '#3b0764', muted: '#6d28d9', border: '#ddd6fe', accent: '#7c3aed', swatch: '#c4b5fd', oscuro: false },
  { id: 'arena', nombre: 'Arena cálida', bg: '#fffbeb', card: '#ffffff', text: '#451a03', muted: '#b45309', border: '#fde68a', accent: '#d97706', swatch: '#fcd34d', oscuro: false },
  { id: 'rosa', nombre: 'Rosa tenue', bg: '#fff1f2', card: '#ffffff', text: '#4c0519', muted: '#be123c', border: '#fecdd3', accent: '#e11d48', swatch: '#fda4af', oscuro: false },
  { id: 'pizarra', nombre: 'Gris ejecutivo', bg: '#e2e8f0', card: '#f8fafc', text: '#0f172a', muted: '#475569', border: '#cbd5e1', accent: '#334155', swatch: '#94a3b8', oscuro: false },
  { id: 'oscuro', nombre: 'Modo oscuro', bg: '#0b1120', card: '#111827', text: '#f8fafc', muted: '#94a3b8', border: '#334155', accent: '#14b8a6', swatch: '#0f172a', oscuro: true },
];

const INDICE_BUSQUEDA_APP = [
  { id: 'pacientes', titulo: 'Pacientes e Historial', ruta: 'Historial', vista: 'historial', desc: 'El expediente de cada paciente, sus compras y evolución clínica.', tags: 'paciente expediente historial ficha cedula clientes' },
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

function aplicarTemaGlobal(idTema) {
  if (typeof document === 'undefined') return;
  const t = TEMAS_UI.find((x) => x.id === idTema) || TEMAS_UI[0];
  document.documentElement.dataset.temaVermas = t.id;
  document.body.style.backgroundColor = t.bg;
  document.body.style.color = t.text;

  let styleEl = document.getElementById(STYLE_ID_TEMA);
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = STYLE_ID_TEMA;
    document.head.appendChild(styleEl);
  }

  if (t.id === 'claro') {
    styleEl.textContent = '';
    return;
  }

  if (t.oscuro) {
    styleEl.textContent = `
      html[data-tema-vermas="oscuro"],
      html[data-tema-vermas="oscuro"] body,
      html[data-tema-vermas="oscuro"] .min-h-screen,
      html[data-tema-vermas="oscuro"] main {
        background-color: ${t.bg} !important;
        color: ${t.text} !important;
      }
      html[data-tema-vermas="oscuro"] aside,
      html[data-tema-vermas="oscuro"] header,
      html[data-tema-vermas="oscuro"] .bg-white {
        background-color: ${t.card} !important;
        color: ${t.text} !important;
        border-color: ${t.border} !important;
      }
      html[data-tema-vermas="oscuro"] [class*="bg-slate-"] {
        background-color: #1e293b !important;
        color: #f8fafc !important;
        border-color: #334155 !important;
      }
      html[data-tema-vermas="oscuro"] [class*="bg-amber-"],
      html[data-tema-vermas="oscuro"] [class*="bg-emerald-"],
      html[data-tema-vermas="oscuro"] [class*="bg-rose-"],
      html[data-tema-vermas="oscuro"] [class*="bg-teal-"],
      html[data-tema-vermas="oscuro"] [class*="bg-indigo-"] {
        background-color: #172033 !important;
        color: #e2e8f0 !important;
        border-color: #334155 !important;
      }
      html[data-tema-vermas="oscuro"] .text-slate-900,
      html[data-tema-vermas="oscuro"] .text-slate-800,
      html[data-tema-vermas="oscuro"] .text-slate-700,
      html[data-tema-vermas="oscuro"] .text-gray-900,
      html[data-tema-vermas="oscuro"] .text-gray-800 {
        color: #f8fafc !important;
      }
      html[data-tema-vermas="oscuro"] .text-slate-600,
      html[data-tema-vermas="oscuro"] .text-slate-500,
      html[data-tema-vermas="oscuro"] .text-slate-400,
      html[data-tema-vermas="oscuro"] .text-gray-600,
      html[data-tema-vermas="oscuro"] .text-gray-500 {
        color: ${t.muted} !important;
      }
      html[data-tema-vermas="oscuro"] .text-teal-700,
      html[data-tema-vermas="oscuro"] .text-teal-800,
      html[data-tema-vermas="oscuro"] .text-teal-900 {
        color: #5eead4 !important;
      }
      html[data-tema-vermas="oscuro"] .text-amber-700,
      html[data-tema-vermas="oscuro"] .text-amber-800,
      html[data-tema-vermas="oscuro"] .text-amber-900,
      html[data-tema-vermas="oscuro"] .text-amber-950 {
        color: #fcd34d !important;
      }
      html[data-tema-vermas="oscuro"] .text-emerald-700,
      html[data-tema-vermas="oscuro"] .text-emerald-800,
      html[data-tema-vermas="oscuro"] .text-emerald-900 {
        color: #6ee7b7 !important;
      }
      html[data-tema-vermas="oscuro"] .text-rose-600,
      html[data-tema-vermas="oscuro"] .text-rose-700,
      html[data-tema-vermas="oscuro"] .text-rose-800,
      html[data-tema-vermas="oscuro"] .text-rose-900 {
        color: #fda4af !important;
      }
      html[data-tema-vermas="oscuro"] input,
      html[data-tema-vermas="oscuro"] select,
      html[data-tema-vermas="oscuro"] textarea {
        background-color: #0f172a !important;
        color: #f8fafc !important;
        border-color: #334155 !important;
      }
      html[data-tema-vermas="oscuro"] .bg-slate-900 {
        background-color: #0f172a !important;
        color: #ffffff !important;
      }
      html[data-tema-vermas="oscuro"] .bg-teal-700,
      html[data-tema-vermas="oscuro"] .bg-emerald-600,
      html[data-tema-vermas="oscuro"] .bg-emerald-700 {
        color: #ffffff !important;
      }
      html[data-tema-vermas="oscuro"] [data-modal-centro-notif="true"] {
        background-color: #111827 !important;
        color: #f8fafc !important;
        border-color: #475569 !important;
      }
    `;
  } else {
    styleEl.textContent = `
      html[data-tema-vermas="${t.id}"],
      html[data-tema-vermas="${t.id}"] body,
      html[data-tema-vermas="${t.id}"] .min-h-screen,
      html[data-tema-vermas="${t.id}"] main {
        background-color: ${t.bg} !important;
        color: ${t.text} !important;
      }
      html[data-tema-vermas="${t.id}"] aside,
      html[data-tema-vermas="${t.id}"] header {
        background-color: ${t.card} !important;
        border-color: ${t.border} !important;
      }
      html[data-tema-vermas="${t.id}"] .bg-slate-50 {
        background-color: ${t.bg} !important;
      }
      html[data-tema-vermas="${t.id}"] .border-slate-200,
      html[data-tema-vermas="${t.id}"] .border-slate-100 {
        border-color: ${t.border} !important;
      }
    `;
  }
}

export default function BarraGlobalHerramientas({
  historial = [],
  pedidos = [],
  busquedaCentral = '',
  abiertoBuscadorCentral = false,
  onCerrarBuscadorCentral,
  onBuscarPedidoCliente,
  onNavegar,
  onAbrirPedido,
  onCargarClinico,
}) {
  const hoy = hoyISO();

  const [menuTema, setMenuTema] = useState(false);
  const [temaActivo, setTemaActivo] = useState('claro');

  const [panelNotif, setPanelNotif] = useState(false);
  const [centroNotifAbierto, setCentroNotifAbierto] = useState(false);
  const [tabNotif, setTabNotif] = useState('todas');
  const [filtroCentro, setFiltroCentro] = useState('por_atender');
  const [atendidasIds, setAtendidasIds] = useState([]);
  const [citasCache, setCitasCache] = useState([]);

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
          aplicarTemaGlobal(tRow.value);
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
      if (e.key === 'Escape') {
        setMenuTema(false);
        setPanelNotif(false);
        setCentroNotifAbierto(false);
        if (typeof onCerrarBuscadorCentral === 'function') onCerrarBuscadorCentral();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCerrarBuscadorCentral]);

  const seleccionarTema = async (idTema) => {
    setTemaActivo(idTema);
    aplicarTemaGlobal(idTema);
    setMenuTema(false);
    await localDb.meta.put({ key: KEY_TEMA_UI, value: idTema, updatedAt: nowIso() }).catch(() => {});
  };

  const marcarNotifAtendida = async (idNotif) => {
    if (atendidasIds.includes(idNotif)) return;
    const siguientes = [...atendidasIds, idNotif];
    setAtendidasIds(siguientes);
    await localDb.meta.put({ key: KEY_NOTIF_ATENDIDAS, value: siguientes, updatedAt: nowIso() }).catch(() => {});
  };

  const notificacionesReales = useMemo(() => {
    const lista = [];
    const idsVigentes = new Set();

    for (const h of (historial || []).slice(0, 60)) {
      if (!h || h.archived_at || h.archivedAt) continue;
      const kAlta =
        esQueratometriaAlta(h, 'k1_d_od') ||
        esQueratometriaAlta(h, 'k2_d_od') ||
        esQueratometriaAlta(h, 'k1_d_oi') ||
        esQueratometriaAlta(h, 'k2_d_oi');
      const notaClin = safeString(h.notas_clinicas).toLowerCase();
      const pruebaAlt = notaClin.includes('amsler') || notaClin.includes('contraste') || notaClin.includes('repetir');

      if (kAlta || pruebaAlt) {
        const id = `exam-${h.id || h.cedula}`;
        idsVigentes.add(id);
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

    for (const c of citasCache) {
      if (!c) continue;
      const estCita = safeString(c.estado);
      if (estCita === 'Cancelada' || estCita === 'Atendida') continue;
      if (safeString(c.fecha) >= hoy) {
        const id = `cita-${c.id}`;
        idsVigentes.add(id);
        lista.push({
          id,
          categoria: 'citas',
          requiereAccion: safeString(c.fecha) === hoy && estCita !== 'Confirmada',
          titulo: `${safeString(c.fecha) === hoy ? 'Cita para hoy' : 'Próxima cita'}: ${c.paciente_nombre}`,
          detalle: `${c.fecha} a las ${c.hora} • ${c.motivo} (${estCita || 'Pendiente'})`,
          fecha: c.fecha,
          botonTexto: 'Ver agenda',
          onAccion: () => onNavegar && onNavegar('agenda'),
        });
      }
    }

    const vistosLab = new Set();
    for (const p of pedidos || []) {
      if (!p) continue;
      const pid = safeString(p.pedido_id || p.id).trim();
      if (!pid || vistosLab.has(pid)) continue;
      vistosLab.add(pid);
      const est = safeString(p.estado).trim();
      if (est === 'Listo para Entrega') {
        const id = `lab-${pid}`;
        idsVigentes.add(id);
        lista.push({
          id,
          categoria: 'laboratorio',
          requiereAccion: true,
          titulo: `Orden lista en sucursal: ${p.nombre}`,
          detalle: `Armazón: ${p.codigo_armazon || 'Propio'} • Lista para entregar`,
          fecha: safeString(p.fecha_venta || p.fecha).slice(0, 10),
          botonTexto: 'Ver orden',
          onAccion: () => (onAbrirPedido ? onAbrirPedido(p) : onNavegar && onNavegar('ordenes_lab')),
        });
      }
    }

    return { lista, idsVigentes };
  }, [historial, citasCache, pedidos, hoy, onCargarClinico, onNavegar, onAbrirPedido]);

  const todasNotif = notificacionesReales.lista;
  const idsVigentes = notificacionesReales.idsVigentes;

  const atendidasVigentes = useMemo(
    () => atendidasIds.filter((id) => idsVigentes.has(id)),
    [atendidasIds, idsVigentes]
  );

  const noAtendidas = useMemo(
    () => todasNotif.filter((n) => !atendidasVigentes.includes(n.id)),
    [todasNotif, atendidasVigentes]
  );

  const notificacionesFiltradasDropdown = useMemo(() => {
    if (tabNotif === 'todas') return noAtendidas;
    return noAtendidas.filter((n) => n.categoria === tabNotif);
  }, [noAtendidas, tabNotif]);

  const notificacionesFiltradasCentro = useMemo(() => {
    let base = todasNotif;
    if (filtroCentro === 'por_atender') {
      base = base.filter((n) => !atendidasVigentes.includes(n.id));
    } else if (filtroCentro === 'atendidas') {
      base = base.filter((n) => atendidasVigentes.includes(n.id));
    }
    if (tabNotif !== 'todas') {
      base = base.filter((n) => n.categoria === tabNotif);
    }
    return base;
  }, [todasNotif, filtroCentro, tabNotif, atendidasVigentes]);

  const modulosCoincidentes = useMemo(() => {
    const q = safeString(busquedaCentral).trim().toLowerCase();
    if (!q) return INDICE_BUSQUEDA_APP.slice(0, 6);
    return INDICE_BUSQUEDA_APP.filter(
      (item) =>
        item.titulo.toLowerCase().includes(q) ||
        item.ruta.toLowerCase().includes(q) ||
        item.desc.toLowerCase().includes(q) ||
        item.tags.toLowerCase().includes(q)
    ).slice(0, 6);
  }, [busquedaCentral]);

  const clientesCoincidentes = useMemo(() => {
    const q = safeString(busquedaCentral).trim().toLowerCase();
    if (q.length < 2) return [];
    const vistos = new Set();
    const res = [];
    for (const p of pedidos || []) {
      if (!p) continue;
      const nom = safeString(p.nombre);
      const ced = safeString(p.cedula);
      const pid = safeString(p.pedido_id || p.id);
      if (`${nom} ${ced} ${pid}`.toLowerCase().includes(q)) {
        const clave = `${ced}_${nom}`.toLowerCase();
        if (vistos.has(clave)) continue;
        vistos.add(clave);
        res.push(p);
        if (res.length >= 4) break;
      }
    }
    return res;
  }, [busquedaCentral, pedidos]);

  return (
    <>
      <div className="flex items-center gap-2">
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setMenuTema((v) => !v);
              setPanelNotif(false);
            }}
            aria-label="Cambiar tema de color"
            title="Personalizar tema visual"
            className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold cursor-pointer inline-flex items-center gap-1"
          >
            <span>🎨</span>
            <span className="hidden xl:inline text-[11px]">Tema</span>
          </button>

          {menuTema && (
            <div className="absolute right-0 top-full mt-2 w-60 bg-white border border-slate-200 rounded-2xl shadow-2xl z-50 p-3.5 space-y-2.5">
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
                      className={`h-8 w-8 rounded-full border-2 flex items-center justify-center text-xs font-black transition cursor-pointer ${
                        sel ? 'border-slate-900 scale-110 shadow-sm' : 'border-slate-300 hover:scale-105'
                      } ${t.oscuro ? 'text-white' : 'text-slate-900'}`}
                    >
                      {sel ? '✓' : ''}
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-slate-600 font-medium">
                Activo: <strong>{TEMAS_UI.find((x) => x.id === temaActivo)?.nombre || 'Claro clásico'}</strong>
              </p>
            </div>
          )}
        </div>

        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setPanelNotif((v) => !v);
              setMenuTema(false);
            }}
            aria-label="Abrir notificaciones"
            title="Notificaciones y alertas"
            className="relative px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold cursor-pointer inline-flex items-center gap-1"
          >
            <span>🔔</span>
            {noAtendidas.length > 0 && (
              <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center shadow-xs">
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
                  className="text-xs font-bold text-teal-700 hover:text-teal-900 cursor-pointer"
                >
                  Ver todo
                </button>
              </div>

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
                    className={`px-2 py-1 rounded-lg transition cursor-pointer ${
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
                          className="px-3 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-bold cursor-pointer"
                        >
                          {n.botonTexto}
                        </button>
                        <button
                          type="button"
                          onClick={() => marcarNotifAtendida(n.id)}
                          className="text-[11px] font-semibold text-slate-400 hover:text-slate-700 cursor-pointer"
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

      {abiertoBuscadorCentral && (
        <div
          className="fixed inset-0 z-40"
          onClick={() => typeof onCerrarBuscadorCentral === 'function' && onCerrarBuscadorCentral()}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="fixed top-16 left-1/2 -translate-x-1/2 w-[min(92vw,36rem)] bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden z-50"
          >
            {clientesCoincidentes.length > 0 && (
              <div className="border-b border-slate-100">
                <p className="px-4 py-2 text-[10px] font-extrabold uppercase tracking-wider text-slate-400 bg-slate-50">
                  Clientes y pedidos
                </p>
                <div className="divide-y divide-slate-100">
                  {clientesCoincidentes.map((cli, i) => (
                    <button
                      key={cli.pedido_id || cli.id || i}
                      type="button"
                      onClick={() => {
                        if (typeof onCerrarBuscadorCentral === 'function') onCerrarBuscadorCentral();
                        if (typeof onAbrirPedido === 'function') {
                          onAbrirPedido(cli);
                        } else if (typeof onBuscarPedidoCliente === 'function') {
                          onBuscarPedidoCliente(busquedaCentral);
                        }
                      }}
                      className="w-full text-left px-4 py-2.5 hover:bg-teal-50/70 flex justify-between items-center text-xs cursor-pointer"
                    >
                      <div>
                        <strong className="text-slate-900">{safeString(cli.nombre)}</strong>
                        <span className="text-slate-500 ml-2">{safeString(cli.cedula)}</span>
                      </div>
                      <span className="text-[11px] font-bold text-teal-700">Abrir pedido →</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div>
              <p className="px-4 py-2 text-[10px] font-extrabold uppercase tracking-wider text-slate-400 bg-slate-50">
                Módulos y funciones del sistema
              </p>
              <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                {modulosCoincidentes.length === 0 ? (
                  <p className="p-5 text-center text-xs text-slate-500">
                    No se encontraron módulos para «{busquedaCentral}».
                  </p>
                ) : (
                  modulosCoincidentes.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        if (typeof onCerrarBuscadorCentral === 'function') onCerrarBuscadorCentral();
                        if (typeof onNavegar === 'function') onNavegar(item.vista);
                      }}
                      className="w-full text-left px-4 py-2.5 hover:bg-slate-50 flex items-center justify-between gap-3 transition cursor-pointer"
                    >
                      <div>
                        <p className="text-xs sm:text-sm font-black text-slate-900">{item.titulo}</p>
                        <p className="text-[11px] font-semibold text-teal-700">{item.ruta}</p>
                        <p className="text-xs text-slate-500">{item.desc}</p>
                      </div>
                      <span className="text-slate-400 font-black text-sm">›</span>
                    </button>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {centroNotifAbierto && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Centro de notificaciones"
          className="fixed inset-0 bg-black/65 flex items-center justify-center z-50 p-4 overflow-y-auto"
          onClick={(e) => e.target === e.currentTarget && setCentroNotifAbierto(false)}
        >
          <div
            data-modal-centro-notif="true"
            className="bg-white rounded-2xl shadow-2xl border border-slate-300 w-full max-w-3xl p-6 space-y-5 my-auto max-h-[85vh] overflow-y-auto"
          >
            <div className="flex justify-between items-start gap-3">
              <div>
                <h3 className="text-xl font-black text-slate-900">Centro de notificaciones</h3>
                <p className="text-xs text-slate-500">
                  Las alertas desaparecen automáticamente al resolverse y lo atendido queda archivado aquí.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCentroNotifAbierto(false)}
                className="px-3.5 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-800 cursor-pointer"
              >
                Cerrar
              </button>
            </div>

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
                <p className="text-2xl font-black text-emerald-900">{atendidasVigentes.length}</p>
              </div>
            </div>

            <div className="flex flex-wrap justify-between gap-2 border-b border-slate-100 pb-3">
              <div className="flex gap-1.5">
                {[
                  { id: 'por_atender', label: `Por atender (${noAtendidas.length})` },
                  { id: 'todas', label: `Todas (${todasNotif.length})` },
                  { id: 'atendidas', label: `Atendidas (${atendidasVigentes.length})` },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFiltroCentro(f.id)}
                    className={`px-3 py-1 rounded-xl text-xs font-bold border cursor-pointer ${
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
                      className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shrink-0 cursor-pointer"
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