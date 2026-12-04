import { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { localDb, nowIso } from '../localDb';
import { hoyISO } from '../fichaClinica';
import { safeString } from '../utilidades';
import { esQueratometriaAlta } from '../reglas';

const KEY_TEMA_UI = 'vermas_tema_ui_v1';
const KEY_NOTIF_ATENDIDAS = 'vermas_notificaciones_atendidas_v1';
const STYLE_ID_TEMA = 'vermas-tema-dinamico';

const TEMAS_UI = [
  { id: 'claro', nombre: 'Claro clásico', bg: '#f8fafc', card: '#ffffff', text: '#0f172a', muted: '#64748b', border: '#e2e8f0', swatch: '#ffffff', oscuro: false },
  { id: 'menta', nombre: 'Verde clínico', bg: '#ecfdf5', card: '#ffffff', text: '#064e3b', muted: '#047857', border: '#a7f3d0', swatch: '#6ee7b7', oscuro: false },
  { id: 'cielo', nombre: 'Azul suave', bg: '#f6fbfd', card: '#ffffff', text: '#263746', muted: '#607785', border: '#d8e5eb', swatch: '#cbdfe8', oscuro: false },
  { id: 'lavanda', nombre: 'Lavanda suave', bg: '#f5f3ff', card: '#ffffff', text: '#3b0764', muted: '#6d28d9', border: '#ddd6fe', accent: '#7c3aed', swatch: '#c4b5fd', oscuro: false },
  { id: 'arena', nombre: 'Arena cálida', bg: '#fffbeb', card: '#ffffff', text: '#451a03', muted: '#b45309', border: '#fde68a', swatch: '#fcd34d', oscuro: false },
  { id: 'rosa', nombre: 'Rosa tenue', bg: '#fff1f2', card: '#ffffff', text: '#4c0519', muted: '#be123c', border: '#fecdd3', swatch: '#fda4af', oscuro: false },
  { id: 'pizarra', nombre: 'Gris ejecutivo', bg: '#e2e8f0', card: '#f8fafc', text: '#0f172a', muted: '#475569', border: '#cbd5e1', swatch: '#94a3b8', oscuro: false },
  { id: 'oscuro', nombre: 'Modo oscuro', bg: '#111827', card: '#1f2937', text: '#f3f4f6', muted: '#9ca3af', border: '#374151', swatch: '#1f2937', oscuro: true },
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
      html[data-tema-vermas="oscuro"] aside:not([data-modal-centro-notif]),
      html[data-tema-vermas="oscuro"] header,
      html[data-tema-vermas="oscuro"] .bg-white:not([data-modal-centro-notif] *) {
        background-color: ${t.card} !important;
        color: ${t.text} !important;
        border-color: ${t.border} !important;
      }
      html[data-tema-vermas="oscuro"] .bg-slate-50:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] .bg-slate-100:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] .bg-gray-50:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] .bg-gray-100:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] .bg-slate-200:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] .bg-gray-200:not([data-modal-centro-notif] *) {
        background-color: ${t.card} !important;
        color: ${t.text} !important;
        border-color: ${t.border} !important;
      }
      html[data-tema-vermas="oscuro"] .bg-slate-300:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] .bg-gray-300:not([data-modal-centro-notif] *) {
        background-color: #334155 !important;
        color: #f1f5f9 !important;
        border-color: #475569 !important;
      }
      html[data-tema-vermas="oscuro"] .bg-slate-400:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] .bg-gray-400:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] .bg-gray-500:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] .bg-gray-600:not([data-modal-centro-notif] *) {
        background-color: #475569 !important;
        color: #f8fafc !important;
        border-color: #64748b !important;
      }
      html[data-tema-vermas="oscuro"] .text-slate-900:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] .text-slate-800:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] .text-slate-700:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] .text-gray-900:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] .text-gray-800:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] .text-gray-700:not([data-modal-centro-notif] *) {
        color: ${t.text} !important;
      }
      html[data-tema-vermas="oscuro"] .text-slate-600:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] .text-slate-500:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] .text-slate-400:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] .text-gray-600:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] .text-gray-500:not([data-modal-centro-notif] *) {
        color: ${t.muted} !important;
      }
      html[data-tema-vermas="oscuro"] .text-slate-950:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] .text-slate-300:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] .text-gray-300:not([data-modal-centro-notif] *) {
        color: #cbd5e1 !important;
      }
      html[data-tema-vermas="oscuro"] .bg-teal-50:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] .bg-teal-100:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] .bg-emerald-50:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] .bg-emerald-100:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] .bg-green-50:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] .bg-green-100:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] [class*="bg-teal-50/"]:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] [class*="bg-emerald-50/"]:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] [class*="bg-green-50/"]:not([data-modal-centro-notif] *) {
        background-color: #123b37 !important;
        color: #d1fae5 !important;
        border-color: #0f766e !important;
      }
      html[data-tema-vermas="oscuro"] .bg-blue-50:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] .bg-blue-100:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] .bg-indigo-50:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] .bg-indigo-100:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] .bg-cyan-50:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] .bg-cyan-100:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] [class*="bg-blue-50/"]:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] [class*="bg-indigo-50/"]:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] [class*="bg-cyan-50/"]:not([data-modal-centro-notif] *) {
        background-color: #173441 !important;
        color: #cffafe !important;
        border-color: #155e75 !important;
      }
      html[data-tema-vermas="oscuro"] .bg-red-50:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] .bg-red-100:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] .bg-rose-50:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] .bg-rose-100:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] [class*="bg-red-50/"]:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] [class*="bg-rose-50/"]:not([data-modal-centro-notif] *) {
        background-color: #3b2228 !important;
        color: #ffe4e6 !important;
        border-color: #7f1d1d !important;
      }
      html[data-tema-vermas="oscuro"] .bg-amber-50:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] .bg-amber-100:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] .bg-yellow-50:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] .bg-yellow-100:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] .bg-orange-50:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] .bg-orange-100:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] [class*="bg-amber-50/"]:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] [class*="bg-yellow-50/"]:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] [class*="bg-orange-50/"]:not([data-modal-centro-notif] *) {
        background-color: #3b2d1b !important;
        color: #fef3c7 !important;
        border-color: #854d0e !important;
      }
      html[data-tema-vermas="oscuro"] .bg-purple-50:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] .bg-purple-100:not([data-modal-centro-notif] *) {
        background-color: #302744 !important;
        color: #ede9fe !important;
        border-color: #6d28d9 !important;
      }
      html[data-tema-vermas="oscuro"] .text-teal-700:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] .text-teal-800:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] .text-teal-900:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] .text-emerald-700:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] .text-emerald-800:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] .text-green-700:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] .text-green-800:not([data-modal-centro-notif] *) {
        color: #6ee7b7 !important;
      }
      html[data-tema-vermas="oscuro"] .text-blue-800:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] .text-blue-900:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] .text-indigo-800:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] .text-indigo-900:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] .text-indigo-950:not([data-modal-centro-notif] *) {
        color: #99f6e4 !important;
      }
      html[data-tema-vermas="oscuro"] .text-red-700:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] .text-red-800:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] .text-red-900:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] .text-rose-700:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] .text-rose-800:not([data-modal-centro-notif] *) {
        color: #fda4af !important;
      }
      html[data-tema-vermas="oscuro"] .text-amber-700:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] .text-amber-800:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] .text-amber-900:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] .text-yellow-800:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] .text-yellow-900:not([data-modal-centro-notif] *) {
        color: #fcd34d !important;
      }
      html[data-tema-vermas="oscuro"] .border-red-200:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] .border-red-300:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] .border-amber-200:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] .border-amber-300:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] .border-yellow-200:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] .border-yellow-300:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] .border-teal-200:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] .border-teal-300:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] .border-emerald-200:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] .border-emerald-300:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] .border-blue-200:not([data-modal-centro-notif] *),
      html[data-tema-vermas="oscuro"] .border-indigo-200:not([data-modal-centro-notif] *) {
        border-color: #475569 !important;
      }
      html[data-tema-vermas="oscuro"] input,
      html[data-tema-vermas="oscuro"] select,
      html[data-tema-vermas="oscuro"] textarea {
        background-color: ${t.card} !important;
        color: ${t.text} !important;
        border-color: ${t.border} !important;
      }
      html[data-tema-vermas="oscuro"] .border-slate-200,
      html[data-tema-vermas="oscuro"] .border-slate-100,
      html[data-tema-vermas="oscuro"] .border-gray-200,
      html[data-tema-vermas="oscuro"] .border-gray-100 {
        border-color: ${t.border} !important;
      }
      html[data-tema-vermas="oscuro"] button[class*="bg-blue-600"],
      html[data-tema-vermas="oscuro"] button[class*="bg-blue-700"],
      html[data-tema-vermas="oscuro"] button[class*="bg-indigo-600"],
      html[data-tema-vermas="oscuro"] button[class*="bg-indigo-700"],
      html[data-tema-vermas="oscuro"] button.bg-slate-900,
      html[data-tema-vermas="oscuro"] button.bg-slate-800 {
        background-color: #0f766e !important;
        color: #f0fdfa !important;
        border-color: #14b8a6 !important;
      }
      html[data-tema-vermas="oscuro"] .text-blue-600,
      html[data-tema-vermas="oscuro"] .text-blue-700,
      html[data-tema-vermas="oscuro"] .text-indigo-600,
      html[data-tema-vermas="oscuro"] .text-indigo-700 {
        color: #5eead4 !important;
      }
      html[data-tema-vermas="oscuro"] [data-tarjeta-paciente="true"] {
        background-color: #111827 !important;
        color: #f3f4f6 !important;
        border-color: #374151 !important;
      }
      html[data-tema-vermas="oscuro"] [data-panel-clinico="true"],
      html[data-tema-vermas="oscuro"] [data-panel-pedido="true"] {
        background-color: #1f2937 !important;
        color: #e5e7eb !important;
        border-color: #374151 !important;
      }
      html[data-tema-vermas="oscuro"] [data-detalle-pedido="true"] {
        background-color: #263449 !important;
        color: #e5e7eb !important;
        border-color: #475569 !important;
      }
      html[data-tema-vermas="oscuro"] [data-panel-clinico="true"] .text-blue-900,
      html[data-tema-vermas="oscuro"] [data-panel-pedido="true"] .text-indigo-900 {
        color: #99f6e4 !important;
      }
      html[data-tema-vermas="oscuro"] [data-tarjeta-paciente="true"] button[class*="bg-indigo-50"],
      html[data-tema-vermas="oscuro"] [data-tarjeta-paciente="true"] button[class*="bg-blue-50"] {
        background-color: #263449 !important;
        color: #ccfbf1 !important;
        border-color: #0f766e !important;
      }
      html[data-tema-vermas="oscuro"] aside[data-app-sidebar="true"] {
        background-color: #111827 !important;
        border-color: #273449 !important;
      }
      html[data-tema-vermas="oscuro"] nav[data-app-sidebar-nav="true"] button {
        color: #cbd5e1 !important;
        background-color: transparent !important;
      }
      html[data-tema-vermas="oscuro"] nav[data-app-sidebar-nav="true"] button:hover {
        color: #f8fafc !important;
        background-color: #263449 !important;
      }
      html[data-tema-vermas="oscuro"] nav[data-app-sidebar-nav="true"] button[class*="bg-slate-900"],
      html[data-tema-vermas="oscuro"] nav[data-app-sidebar-nav="true"] button[class*="bg-teal-700"] {
        color: #f0fdfa !important;
        background-color: #0f766e !important;
        border-color: #14b8a6 !important;
      }
      html[data-tema-vermas="oscuro"] nav[data-app-sidebar-nav="true"] button[class*="bg-teal-50"] {
        color: #a7f3d0 !important;
        background-color: #123b37 !important;
        border-color: #0f766e !important;
      }
      html[data-tema-vermas="oscuro"] aside[data-app-sidebar="true"] [data-sidebar-footer="true"] {
        background-color: #0b1220 !important;
        color: #e2e8f0 !important;
        border-color: #273449 !important;
      }
      html[data-tema-vermas="oscuro"] aside[data-app-sidebar="true"] [data-sidebar-footer="true"] button[class*="bg-white"] {
        background-color: #263449 !important;
        color: #e2e8f0 !important;
        border-color: #475569 !important;
      }
      html[data-tema-vermas="oscuro"] aside[data-app-sidebar="true"] [data-sidebar-footer="true"] button[class*="bg-red-50"] {
        background-color: #3b2228 !important;
        color: #fecdd3 !important;
        border-color: #7f1d1d !important;
      }
      html[data-tema-vermas="oscuro"] aside[data-app-sidebar="true"] [data-sidebar-footer="true"] button:focus-visible {
        outline: 2px solid #2dd4bf;
        outline-offset: 2px;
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
                </button>                <button type="button" onClick={() => setPanelNotif(false)} aria-label="Cerrar notificaciones" className="p-1 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer">×</button>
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
                  notificacionesFiltradasDropdown.slice(0, 5).map((n) => (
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
                          className="px-3 py-1 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-[11px] font-bold cursor-pointer"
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

      {centroNotifAbierto && createPortal((
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-centro-notificaciones"
          className="fixed inset-0 z-[70] overflow-y-auto overscroll-contain bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
          onClick={(e) => e.target === e.currentTarget && setCentroNotifAbierto(false)}
        >
          <div
            data-modal-centro-notif="true"
            style={{
              backgroundColor: esOscuro ? '#111827' : '#ffffff',
              color: esOscuro ? '#f3f4f6' : '#0f172a',
              borderColor: esOscuro ? '#374151' : '#cbd5e1',
            }}
            className="rounded-2xl shadow-2xl border w-full max-w-6xl max-h-[calc(100dvh-1rem)] sm:max-h-[calc(100dvh-2rem)] min-h-0 overflow-hidden flex flex-col"
          >
            <div
              style={{ borderColor: esOscuro ? '#1e293b' : '#e2e8f0' }}
              className="px-4 sm:px-6 py-3 sm:py-4 border-b flex justify-between items-center gap-3 shrink-0"
            >
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setCentroNotifAbierto(false)}
                  style={{
                    backgroundColor: esOscuro ? '#1e293b' : '#f1f5f9',
                    color: esOscuro ? '#f3f4f6' : '#0f172a',
                    borderColor: esOscuro ? '#374151' : '#cbd5e1',
                  }}
                  className="px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer"
                >
                  ← Volver
                </button>
                <div>
                  <h3 id="titulo-centro-notificaciones" className="text-lg font-black">Centro de notificaciones</h3>
                  <p style={{ color: esOscuro ? '#94a3b8' : '#64748b' }} className="text-xs">
                    Lo que atiendes en la campana queda archivado aquí en el historial.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCentroNotifAbierto(false)}
                aria-label="Cerrar centro de notificaciones"
                title="Cerrar"
                style={{
                  backgroundColor: esOscuro ? '#1e293b' : '#f1f5f9',
                  color: esOscuro ? '#e2e8f0' : '#334155',
                  borderColor: esOscuro ? '#475569' : '#cbd5e1',
                }}
                className="shrink-0 w-9 h-9 rounded-xl border text-xl font-bold leading-none hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-400"
              >
                ×
              </button>
            </div>

            <div className="p-4 sm:p-6 max-h-[calc(100dvh-7rem)] overflow-y-auto overscroll-contain space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div
                  style={{
                    backgroundColor: esOscuro ? '#1e293b' : '#f8fafc',
                    borderColor: esOscuro ? '#334155' : '#e2e8f0',
                  }}
                  className="p-4 rounded-xl border"
                >
                  <p style={{ color: esOscuro ? '#94a3b8' : '#64748b' }} className="text-[11px] font-bold uppercase">
                    Por atender
                  </p>
                  <p className="text-2xl font-black mt-0.5">{noAtendidas.length}</p>
                </div>
                <div
                  style={{
                    backgroundColor: esOscuro ? '#1e293b' : '#fffbeb',
                    borderColor: esOscuro ? '#78350f' : '#fde68a',
                  }}
                  className="p-4 rounded-xl border"
                >
                  <p style={{ color: esOscuro ? '#fcd34d' : '#92400e' }} className="text-[11px] font-bold uppercase">
                    Requieren acción
                  </p>
                  <p style={{ color: esOscuro ? '#fde68a' : '#78350f' }} className="text-2xl font-black mt-0.5">
                    {noAtendidas.filter((n) => n.requiereAccion).length}
                  </p>
                </div>
                <div
                  style={{
                    backgroundColor: esOscuro ? '#1e293b' : '#ecfdf5',
                    borderColor: esOscuro ? '#065f46' : '#a7f3d0',
                  }}
                  className="p-4 rounded-xl border"
                >
                  <p style={{ color: esOscuro ? '#6ee7b7' : '#065f46' }} className="text-[11px] font-bold uppercase">
                    Atendidas
                  </p>
                  <p style={{ color: esOscuro ? '#a7f3d0' : '#064e3b' }} className="text-2xl font-black mt-0.5">
                    {atendidasVigentes.length}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-[13rem_minmax(0,1fr)] gap-4 sm:gap-5 items-start">
                <div
                  style={{
                    backgroundColor: esOscuro ? '#1e293b' : '#f8fafc',
                    borderColor: esOscuro ? '#334155' : '#e2e8f0',
                  }}
                  className="p-3 rounded-xl border space-y-1"
                >
                  <p style={{ color: esOscuro ? '#94a3b8' : '#64748b' }} className="px-2 py-1 text-[10px] font-extrabold uppercase tracking-wider">
                    Tipo
                  </p>
                  {[
                    { id: 'todas', label: `Todas (${todasNotif.length})` },
                    { id: 'examenes', label: `Exámenes (${todasNotif.filter((n) => n.categoria === 'examenes').length})` },
                    { id: 'citas', label: `Citas (${todasNotif.filter((n) => n.categoria === 'citas').length})` },
                    { id: 'laboratorio', label: `Laboratorio (${todasNotif.filter((n) => n.categoria === 'laboratorio').length})` },
                  ].map((cat) => {
                    const activo = tipoCentro === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setTipoCentro(cat.id)}
                        style={{
                          backgroundColor: activo ? '#0f766e' : 'transparent',
                          color: activo ? '#ffffff' : (esOscuro ? '#cbd5e1' : '#334155'),
                        }}
                        className="w-full text-left px-3 py-2 rounded-lg text-xs font-bold transition cursor-pointer"
                      >
                        {cat.label}
                      </button>
                    );
                  })}
                </div>

                <div className="space-y-3 min-w-0">
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { id: 'por_atender', label: `Por atender (${noAtendidas.length})` },
                      { id: 'todas', label: `Todas (${todasNotif.length})` },
                      { id: 'atendidas', label: `Atendidas (${atendidasVigentes.length})` },
                    ].map((f) => {
                      const activo = filtroCentro === f.id;
                      return (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setFiltroCentro(f.id)}
                          style={{
                            backgroundColor: activo ? '#0f766e' : (esOscuro ? '#1f2937' : '#ffffff'),
                            color: activo ? '#ffffff' : (esOscuro ? '#cbd5e1' : '#475569'),
                            borderColor: activo ? 'transparent' : (esOscuro ? '#334155' : '#cbd5e1'),
                          }}
                          className="px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer"
                        >
                          {f.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="space-y-2.5">
                    {notificacionesFiltradasCentro.length === 0 ? (
                      <div
                        style={{
                          backgroundColor: esOscuro ? '#1e293b' : '#f8fafc',
                          borderColor: esOscuro ? '#334155' : '#e2e8f0',
                          color: esOscuro ? '#94a3b8' : '#64748b',
                        }}
                        className="p-8 rounded-xl border text-center text-xs font-medium"
                      >
                        No hay notificaciones en esta vista.
                      </div>
                    ) : (
                      notificacionesFiltradasCentro.map((n) => (
                        <div
                          key={n.id}
                          style={{
                            backgroundColor: esOscuro ? '#1e293b' : '#f8fafc',
                            borderColor: esOscuro ? '#334155' : '#e2e8f0',
                          }}
                          className="p-4 rounded-xl border flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3"
                        >
                          <div className="space-y-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <strong className="text-sm">{n.titulo}</strong>
                              {n.requiereAccion && (
                                <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-extrabold uppercase">
                                  Requiere acción
                                </span>
                              )}
                            </div>
                            <p style={{ color: esOscuro ? '#cbd5e1' : '#475569' }} className="text-xs">
                              {n.detalle}
                            </p>
                            <p style={{ color: esOscuro ? '#94a3b8' : '#94a3b8' }} className="text-[11px]">
                              {n.fecha}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              marcarNotifAtendida(n.id);
                              setCentroNotifAbierto(false);
                              n.onAccion();
                            }}
                            style={{
                              backgroundColor: esOscuro ? '#0f766e' : '#0f172a',
                              color: '#ffffff',
                            }}
                            className="px-4 py-2 rounded-xl text-xs font-bold shrink-0 cursor-pointer"
                          >
                            {n.botonTexto}
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      ), document.body)}
    </>
  );
}
