import { lazy, Suspense, useState, useEffect, useMemo } from 'react';
import { localDb, nowIso } from '../localDb';
import { hoyISO } from '../fichaClinica';
import { safeString, safeNum } from '../utilidades';
import { esQueratometriaAlta, calcularSaldo } from '../reglas';

const CentroNotificacionesModal = lazy(() => import('./CentroNotificacionesModal.jsx'));

const KEY_TEMA_UI = 'vermas_tema_ui_v1';
const KEY_NOTIF_ATENDIDAS = 'vermas_notificaciones_atendidas_v1';
const STYLE_ID_TEMA = 'vermas-tema-dinamico';

const TEMAS_UI = [
  { id: 'claro', nombre: 'Clínico Moderno', bg: '#f4f7f8', card: '#ffffff', text: '#0f172a', muted: '#526475', border: '#dbe5e8', swatch: '#0d9488', oscuro: false },
  { id: 'menta', nombre: 'Esmeralda suave', bg: '#ecfdf5', card: '#ffffff', text: '#064e3b', muted: '#047857', border: '#a7f3d0', swatch: '#6ee7b7', oscuro: false },
  { id: 'cielo', nombre: 'Azul clínico', bg: '#f3f8fb', card: '#ffffff', text: '#1e293b', muted: '#52687a', border: '#cfe0ea', swatch: '#93c5fd', oscuro: false },
  { id: 'lavanda', nombre: 'Lavanda suave', bg: '#f5f3ff', card: '#ffffff', text: '#3b0764', muted: '#6d28d9', border: '#ddd6fe', accent: '#7c3aed', swatch: '#c4b5fd', oscuro: false },
  { id: 'arena', nombre: 'Boutique cálido', bg: '#faf8f5', card: '#ffffff', text: '#292524', muted: '#78716c', border: '#e7e5e4', swatch: '#fcd34d', oscuro: false },
  { id: 'rosa', nombre: 'Rosa tenue', bg: '#fff1f2', card: '#ffffff', text: '#4c0519', muted: '#be123c', border: '#fecdd3', swatch: '#fda4af', oscuro: false },
  { id: 'pizarra', nombre: 'Pizarra ejecutivo', bg: '#e8eef3', card: '#f8fafc', text: '#0f172a', muted: '#475569', border: '#cbd5e1', swatch: '#94a3b8', oscuro: false },
  { id: 'oscuro', nombre: 'Gabinete oscuro', bg: '#0b1120', card: '#131c2e', text: '#f1f5f9', muted: '#94a3b8', border: '#283650', swatch: '#131c2e', oscuro: true },
];

const INDICE_BUSQUEDA_APP = [
  { id: 'pacientes', titulo: 'Pacientes e Historial', ruta: 'Clínica › Pacientes', vista: 'historial', desc: 'El expediente de cada paciente, sus compras y evolución clínica.', tags: 'paciente expediente historial ficha cedula clientes' },
  { id: 'examenes', titulo: 'Exámenes del día', ruta: 'Clínica › Exámenes del día', vista: 'examenes_dia', desc: 'Consultas del día, cola de espera, borradores e importación CSV.', tags: 'examen consulta refraccion hoy importar' },
  { id: 'recall', titulo: 'Seguimiento y Recall WhatsApp', ruta: 'Clínica › Seguimiento CRM', vista: 'seguimiento_pacientes', desc: 'Control anual a los 12 meses, adaptación de progresivos y recetas sin compra.', tags: 'recall crm whatsapp recordatorio anual adaptacion seguimiento' },
  { id: 'clinica', titulo: 'Nueva medición clínica', ruta: 'Clínica › Evaluación', vista: 'nueva_medicion', desc: 'Registro de agudeza visual, refracción, queratometría y CIE-10.', tags: 'medicion graduacion lentes receta' },
  { id: 'agenda', titulo: 'Agenda de citas', ruta: 'Clínica › Agenda', vista: 'agenda', desc: 'Las citas del día, la semana y el mes con recordatorio WhatsApp.', tags: 'cita agenda horario turno' },
  { id: 'pedidos', titulo: 'Pedidos y Punto de Venta', ruta: 'Óptica y Taller › Pedidos', vista: 'pedidos_lista', desc: 'Ventas, asistente óptico, abonos, saldos pendientes y garantías.', tags: 'venta pedido cobro abono factura garantia pos' },
  { id: 'ordenes_lab', titulo: 'Órdenes de laboratorio', ruta: 'Óptica y Taller › Taller Lab', vista: 'ordenes_lab', desc: 'Los lentes que se mandan a hacer, medidas de montaje y avance.', tags: 'laboratorio taller orden montaje tinte' },
  { id: 'entregas', titulo: 'Seguimiento de entregas', ruta: 'Óptica y Taller › Entregas', vista: 'seguimiento_entregas', desc: 'En qué va cada pedido hasta entregarlo al cliente.', tags: 'entrega listo avisar cliente' },
  { id: 'caja', titulo: 'Caja diaria y cortes', ruta: 'Finanzas › Caja y Gastos', vista: 'caja', desc: 'Abrir y cerrar caja, cortes, entradas y salidas de efectivo.', tags: 'caja corte efectivo arqueo dinero' },
  { id: 'pago_servicios', titulo: 'Pago de servicios y gastos', ruta: 'Finanzas › Caja y Gastos', vista: 'pago_servicios', desc: 'Registro de luz, agua, internet, arriendo y gastos operativos.', tags: 'servicio gasto luz agua arriendo internet' },
  { id: 'inventario', titulo: 'Productos e Inventario', ruta: 'Catálogo › Inventario', vista: 'inventario', desc: 'El catálogo de armazones, rotación, accesorios y existencias.', tags: 'inventario armazon stock producto' },
  { id: 'tarifario', titulo: 'Tarifario y Combos', ruta: 'Catálogo › Tarifario', vista: 'precios', desc: 'Precios por rango dióptrico, tratamientos y combos.', tags: 'tarifario precio combo lente' },
  { id: 'optotipos', titulo: 'Optotipos y Pruebas visuales', ruta: 'Clínica › Optotipos', vista: 'optotipos_pruebas', desc: 'Cartilla Snellen, Ishihara, Rejilla de Amsler y contraste.', tags: 'optotipo ishihara amsler contraste' },
  { id: 'dashboard', titulo: 'Analítica, Conversión y Metas', ruta: 'Principal › Inicio', vista: 'dashboard', desc: 'Indicadores financieros, conversión clínica a venta y stock estancado.', tags: 'meta analitica resumen ventas conversion rotacion' },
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
    const S = 'html[data-tema-vermas="oscuro"]';
    const N = ':not([data-modal-centro-notif] *)';
    styleEl.textContent = `
      ${S}, ${S} body, ${S} .min-h-screen, ${S} main { background-color:${t.bg}!important; color:${t.text}!important; }
      ${S} aside:not([data-modal-centro-notif]), ${S} header,
      ${S} :is(.bg-white,.bg-slate-50,.bg-slate-100,.bg-gray-50,.bg-gray-100,.bg-slate-200,.bg-gray-200)${N} {
        background-color:${t.card}!important; color:${t.text}!important; border-color:${t.border}!important;
      }
      ${S} :is(.bg-slate-300,.bg-gray-300)${N} { background-color:#334155!important; color:#f1f5f9!important; border-color:#475569!important; }
      ${S} :is(.bg-slate-400,.bg-gray-400,.bg-gray-500,.bg-gray-600)${N} { background-color:#475569!important; color:#f8fafc!important; border-color:#64748b!important; }
      ${S} :is(.text-slate-900,.text-slate-800,.text-slate-700,.text-gray-900,.text-gray-800,.text-gray-700)${N} { color:${t.text}!important; }
      ${S} :is(.text-slate-600,.text-slate-500,.text-slate-400,.text-gray-600,.text-gray-500)${N} { color:${t.muted}!important; }
      ${S} :is(.text-slate-950,.text-slate-300,.text-gray-300)${N} { color:#cbd5e1!important; }
      ${S} :is(.bg-teal-50,.bg-teal-100,.bg-emerald-50,.bg-emerald-100,.bg-green-50,.bg-green-100,[class*="bg-teal-50/"],[class*="bg-emerald-50/"],[class*="bg-green-50/"])${N} {
        background-color:#123b37!important; color:#d1fae5!important; border-color:#0f766e!important;
      }
      ${S} :is(.bg-blue-50,.bg-blue-100,.bg-indigo-50,.bg-indigo-100,.bg-cyan-50,.bg-cyan-100,.bg-sky-50,.bg-sky-100,[class*="bg-blue-50/"],[class*="bg-indigo-50/"],[class*="bg-cyan-50/"],[class*="bg-sky-50/"])${N} {
        background-color:#173441!important; color:#cffafe!important; border-color:#155e75!important;
      }
      ${S} :is(.bg-red-50,.bg-red-100,.bg-rose-50,.bg-rose-100,[class*="bg-red-50/"],[class*="bg-rose-50/"])${N} {
        background-color:#3b2228!important; color:#ffe4e6!important; border-color:#7f1d1d!important;
      }
      ${S} :is(.bg-amber-50,.bg-amber-100,.bg-yellow-50,.bg-yellow-100,.bg-orange-50,.bg-orange-100,[class*="bg-amber-50/"],[class*="bg-yellow-50/"],[class*="bg-orange-50/"])${N} {
        background-color:#3b2d1b!important; color:#fef3c7!important; border-color:#854d0e!important;
      }
      ${S} :is(.bg-purple-50,.bg-purple-100)${N} { background-color:#302744!important; color:#ede9fe!important; border-color:#6d28d9!important; }
      ${S} :is(.text-teal-700,.text-teal-800,.text-teal-900,.text-emerald-700,.text-emerald-800,.text-green-700,.text-green-800)${N} { color:#6ee7b7!important; }
      ${S} :is(.text-blue-800,.text-blue-900,.text-sky-800,.text-sky-900,.text-indigo-800,.text-indigo-900,.text-indigo-950)${N} { color:#99f6e4!important; }
      ${S} :is(.text-red-700,.text-red-800,.text-red-900,.text-rose-700,.text-rose-800)${N} { color:#fda4af!important; }
      ${S} :is(.text-amber-700,.text-amber-800,.text-amber-900,.text-yellow-800,.text-yellow-900)${N} { color:#fcd34d!important; }
      ${S} :is(.border-red-200,.border-red-300,.border-rose-200,.border-amber-200,.border-amber-300,.border-yellow-200,.border-yellow-300,.border-teal-200,.border-teal-300,.border-emerald-200,.border-emerald-300,.border-blue-200,.border-sky-200,.border-indigo-200)${N} { border-color:#475569!important; }
      ${S} :is(input,select,textarea) { background-color:${t.card}!important; color:${t.text}!important; border-color:${t.border}!important; }
      ${S} :is(.border-slate-200,.border-slate-100,.border-gray-200,.border-gray-100) { border-color:${t.border}!important; }
      ${S} :is(button[class*="bg-blue-600"],button[class*="bg-blue-700"],button[class*="bg-indigo-600"],button[class*="bg-indigo-700"],button.bg-slate-900,button.bg-slate-800) {
        background-color:#0f766e!important; color:#f0fdfa!important; border-color:#14b8a6!important;
      }
      ${S} :is(.text-blue-600,.text-blue-700,.text-indigo-600,.text-indigo-700) { color:#5eead4!important; }
      ${S} [data-tarjeta-paciente="true"] { background-color:#111827!important; color:#f3f4f6!important; border-color:#374151!important; }
      ${S} :is([data-panel-clinico="true"],[data-panel-pedido="true"]) { background-color:#1f2937!important; color:#e5e7eb!important; border-color:#374151!important; }
      ${S} [data-detalle-pedido="true"] { background-color:#263449!important; color:#e5e7eb!important; border-color:#475569!important; }
      ${S} aside[data-app-sidebar="true"] { background-color:#111827!important; border-color:#273449!important; }
      ${S} nav[data-app-sidebar-nav="true"] button { color:#cbd5e1!important; background-color:transparent!important; }
      ${S} nav[data-app-sidebar-nav="true"] button:hover { color:#f8fafc!important; background-color:#263449!important; }
      ${S} nav[data-app-sidebar-nav="true"] :is(button[class*="bg-slate-900"],button[class*="bg-teal-600"],button[class*="bg-teal-700"]) {
        color:#f0fdfa!important; background-color:#0f766e!important; border-color:#14b8a6!important;
      }
      ${S} aside[data-app-sidebar="true"] [data-sidebar-footer="true"] { background-color:#0b1220!important; color:#e2e8f0!important; border-color:#273449!important; }
    `;
  } else {
    const S = `html[data-tema-vermas="${t.id}"]`;
    styleEl.textContent = `
      ${S}, ${S} :is(body,.min-h-screen,main) { background-color:${t.bg}!important; color:${t.text}!important; }
      ${S} :is(aside,header) { background-color:${t.card}!important; border-color:${t.border}!important; }
      ${S} .bg-slate-50 { background-color:${t.bg}!important; }
      ${S} :is(.border-slate-200,.border-slate-100) { border-color:${t.border}!important; }
    `;
  }
}

export default function BarraGlobalHerramientas({
  historial = [],
  pedidos = [],
  inventario = [],
  borradorActivo = null,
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
  const [tipoCentro, setTipoCentro] = useState('todas');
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

    // 1. Borrador activo sin guardar en cualquier sección
    if (borradorActivo) {
      const idBorr = `borrador-${borradorActivo.tipo}`;
      idsVigentes.add(idBorr);
      lista.push({
        id: idBorr,
        categoria: 'examenes',
        requiereAccion: true,
        titulo: `Documento sin guardar: ${borradorActivo.tipo}`,
        detalle: borradorActivo.descripcion,
        fecha: hoy,
        botonTexto: 'Continuar edición',
        onAccion: () => borradorActivo.recuperar && borradorActivo.recuperar(),
      });
    }

    // 2. Pacientes recién creados, exámenes inconclusos, queratometrías altas y pruebas alteradas
    const pacientesEvaluados = new Set();
    for (const h of (historial || []).slice(0, 80)) {
      if (!h || h.archived_at || h.archivedAt) continue;
      const nombrePac = safeString(h.nombre).trim();
      if (!nombrePac || nombrePac.toUpperCase() === 'CONSUMIDOR FINAL') continue;

      const cedulaPac = safeString(h.cedula).trim();
      const clavePac = (cedulaPac || nombrePac).toLowerCase();
      const notaClin = safeString(h.notas_clinicas).trim();
      const notaMin = notaClin.toLowerCase();

      const kAlta =
        esQueratometriaAlta(h, 'k1_d_od') ||
        esQueratometriaAlta(h, 'k2_d_od') ||
        esQueratometriaAlta(h, 'k1_d_oi') ||
        esQueratometriaAlta(h, 'k2_d_oi');
      const pruebaAlt = notaMin.includes('amsler') || notaMin.includes('contraste') || notaMin.includes('repetir');

      if (kAlta || pruebaAlt) {
        const id = `exam-${h.id || clavePac}`;
        idsVigentes.add(id);
        lista.push({
          id,
          categoria: 'examenes',
          requiereAccion: true,
          titulo: kAlta ? `Queratometría alta (>47.00 D): ${nombrePac}` : `Prueba clínica alterada: ${nombrePac}`,
          detalle: kAlta
            ? `OD K1:${h.k1_d_od || '-'} K2:${h.k2_d_od || '-'} • OI K1:${h.k1_d_oi || '-'} K2:${h.k2_d_oi || '-'}`
            : notaClin,
          fecha: safeString(h.fecha).slice(0, 10),
          botonTexto: 'Ver examen',
          onAccion: () => onCargarClinico && onCargarClinico(h),
        });
      }

      if (!pacientesEvaluados.has(clavePac)) {
        pacientesEvaluados.add(clavePac);
        const faltantes = [];
        const sinRefraccion =
          !safeString(h.esfera_od).trim() &&
          !safeString(h.esfera_oi).trim() &&
          !safeString(h.cilindro_od).trim() &&
          !safeString(h.cilindro_oi).trim();
        const pendienteExplicitamente =
          notaMin.includes('pendiente de examen') || notaMin.includes('registro rápido');

        if (pendienteExplicitamente || sinRefraccion) faltantes.push('completar examen visual');
        if (!cedulaPac || cedulaPac.toUpperCase().startsWith('PAC-')) faltantes.push('cédula/documento');
        if (!safeString(h.telefono).trim()) faltantes.push('teléfono');
        if (!safeString(h.fecha_nacimiento).trim()) faltantes.push('fecha de nacimiento');

        if (faltantes.length > 0) {
          const idInc = `inc-${h.id || clavePac}`;
          idsVigentes.add(idInc);
          lista.push({
            id: idInc,
            categoria: 'examenes',
            requiereAccion: true,
            titulo: `Ficha incompleta: ${nombrePac}`,
            detalle: `Falta: ${faltantes.join(', ')}.`,
            fecha: safeString(h.fecha).slice(0, 10) || hoy,
            botonTexto: 'Completar ficha',
            onAccion: () => onCargarClinico && onCargarClinico(h),
          });
        }
      }
    }

    // 3. Citas de agenda pendientes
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

    // 4. Órdenes listas en laboratorio y pedidos con saldo pendiente
    const vistosLab = new Set();
    for (const p of pedidos || []) {
      if (!p) continue;
      const pid = safeString(p.pedido_id || p.id).trim();
      if (!pid || vistosLab.has(pid)) continue;
      vistosLab.add(pid);
      const est = safeString(p.estado).trim();
      if (est.toLowerCase() === 'anulado') continue;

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
      } else {
        const saldo = calcularSaldo(safeNum(p.venta), p.descuento, safeNum(p.abono));
        if (saldo > 0.01) {
          const idSaldo = `saldo-${pid}`;
          idsVigentes.add(idSaldo);
          lista.push({
            id: idSaldo,
            categoria: 'laboratorio',
            requiereAccion: false,
            titulo: `Saldo pendiente ($${saldo.toFixed(2)}): ${safeString(p.nombre) || 'Cliente'}`,
            detalle: `Estado: ${est || 'En proceso'} • Total: $${safeNum(p.venta).toFixed(2)}`,
            fecha: safeString(p.fecha_venta || p.fecha).slice(0, 10),
            botonTexto: 'Cobrar / Abrir',
            onAccion: () => (onAbrirPedido ? onAbrirPedido(p) : onNavegar && onNavegar('pedidos_lista')),
          });
        }
      }
    }

    // 5. Alertas de stock bajo en inventario
    for (const item of inventario || []) {
      if (!item || item.archived_at) continue;
      const stock = safeNum(item.stock);
      if (stock <= 2) {
        const idStock = `stock-${item.id || item.codigo}`;
        idsVigentes.add(idStock);
        const nombreProd = safeString(item.nombre_accesorio || item.codigo || 'Producto');
        lista.push({
          id: idStock,
          categoria: 'laboratorio',
          requiereAccion: stock <= 0,
          titulo: stock <= 0 ? `Sin stock: ${nombreProd}` : `Stock bajo (${stock} ud.): ${nombreProd}`,
          detalle: `${safeString(item.categoria || 'Catálogo')} • Reponer existencias`,
          fecha: hoy,
          botonTexto: 'Ir a inventario',
          onAccion: () => onNavegar && onNavegar('inventario'),
        });
      }
    }

    return { lista, idsVigentes };
  }, [borradorActivo, historial, citasCache, pedidos, inventario, hoy, onCargarClinico, onNavegar, onAbrirPedido]);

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
    if (tipoCentro !== 'todas') {
      base = base.filter((n) => n.categoria === tipoCentro);
    }
    return base;
  }, [todasNotif, filtroCentro, tipoCentro, atendidasVigentes]);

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
    for (const h of historial || []) {
      if (!h || h.archived_at || h.archivedAt) continue;
      const nom = safeString(h.nombre);
      const ced = safeString(h.cedula);
      const tel = safeString(h.telefono);
      if (!nom || nom.toUpperCase() === 'CONSUMIDOR FINAL') continue;
      if (`${nom} ${ced} ${tel}`.toLowerCase().includes(q)) {
        const clave = `${ced}_${nom}`.toLowerCase();
        if (vistos.has(clave)) continue;
        vistos.add(clave);
        res.push(h);
        if (res.length >= 4) break;
      }
    }
    return res;
  }, [busquedaCentral, historial]);

  const esOscuro = temaActivo === 'oscuro';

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
              setCentroNotifAbierto(false);
              setMenuTema(false);
            }}
            aria-label="Abrir notificaciones"
            aria-expanded={panelNotif}
            aria-controls="panel-vista-previa-notificaciones"
            title="Notificaciones y pendientes globales"
            className="relative px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold cursor-pointer inline-flex items-center gap-1"
          >
            <span>🔔</span>
            {noAtendidas.length > 0 && (
              <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center shadow-xs">
                {noAtendidas.length}
              </span>
            )}
          </button>

          {panelNotif && !centroNotifAbierto && (
            <div id="panel-vista-previa-notificaciones" className="absolute right-0 top-full mt-2 w-[min(92vw,24rem)] bg-white border border-slate-200 rounded-2xl shadow-2xl z-50 overflow-hidden">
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
                    setTipoCentro('todas');
                    setFiltroCentro('por_atender');
                    setCentroNotifAbierto(true);
                  }}
                  className="text-xs font-bold text-teal-700 hover:text-teal-900 cursor-pointer"
                >
                  Ver todo
                </button>
                <button type="button" onClick={() => setPanelNotif(false)} aria-label="Cerrar notificaciones" className="p-1 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer">×</button>
              </div>

              <div className="flex gap-1 px-3 py-2 bg-slate-50 border-b border-slate-100 text-[11px] font-bold">
                {[
                  { id: 'todas', label: `Todas (${noAtendidas.length})` },
                  { id: 'examenes', label: `Fichas/Exám. (${noAtendidas.filter((n) => n.categoria === 'examenes').length})` },
                  { id: 'citas', label: `Citas (${noAtendidas.filter((n) => n.categoria === 'citas').length})` },
                  { id: 'laboratorio', label: `Ventas/Lab (${noAtendidas.filter((n) => n.categoria === 'laboratorio').length})` },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTabNotif(t.id)}
                    className={`px-2 py-1 rounded-lg transition cursor-pointer ${
                      tabNotif === t.id ? 'bg-teal-700 text-white' : 'text-slate-600 hover:bg-slate-200/70'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div className="max-h-[min(58vh,24rem)] overflow-y-auto divide-y divide-slate-100">
                {notificacionesFiltradasDropdown.length === 0 ? (
                  <p className="p-6 text-center text-xs text-slate-500">
                    No tienes alertas pendientes en esta categoría.
                  </p>
                ) : (
                  notificacionesFiltradasDropdown.slice(0, 6).map((n) => (
                    <div key={n.id} className="p-3.5 space-y-2 hover:bg-slate-50/70">
                      <div className="flex justify-between items-start gap-2">
                        <p className="text-xs font-black text-slate-900">{n.titulo}</p>
                        {n.requiereAccion && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[9px] font-extrabold uppercase shrink-0">
                            Pendiente
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-600 line-clamp-2">{n.detalle}</p>
                      <div className="flex items-center justify-between pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setPanelNotif(false);
                            n.onAccion();
                          }}
                          className="px-3 py-1 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-[11px] font-bold cursor-pointer"
                        >
                          {n.botonTexto}
                        </button>
                        <button
                          type="button"
                          onClick={() => marcarNotifAtendida(n.id)}
                          className="text-[11px] font-semibold text-slate-400 hover:text-slate-700 cursor-pointer"
                        >
                          Descartar aviso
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

      {abiertoBuscadorCentral && Boolean(safeString(busquedaCentral).trim()) && (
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
                  Pacientes (abrir última ficha clínica)
                </p>
                <div className="divide-y divide-slate-100">
                  {clientesCoincidentes.map((cli, i) => (
                    <button
                      key={cli.id || cli.cedula || i}
                      type="button"
                      onClick={() => {
                        if (typeof onCerrarBuscadorCentral === 'function') onCerrarBuscadorCentral();
                        if (typeof onCargarClinico === 'function') {
                          onCargarClinico(cli);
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
                      <span className="text-[11px] font-bold text-teal-700">Abrir última ficha →</span>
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
        <Suspense fallback={null}>
          <CentroNotificacionesModal
            esOscuro={esOscuro}
            noAtendidas={noAtendidas}
            atendidasVigentes={atendidasVigentes}
            todasNotif={todasNotif}
            tipoCentro={tipoCentro}
            setTipoCentro={setTipoCentro}
            filtroCentro={filtroCentro}
            setFiltroCentro={setFiltroCentro}
            notificacionesFiltradasCentro={notificacionesFiltradasCentro}
            marcarNotifAtendida={marcarNotifAtendida}
            onCerrar={() => setCentroNotifAbierto(false)}
          />
        </Suspense>
      )}
    </>
  );
}