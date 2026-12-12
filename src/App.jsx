import { lazy, Suspense, useEffect, useState, useRef, useMemo } from 'react';
import { useGestor } from './useGestor';
import { supabase } from './supabaseClient';
import { localDb, createUuid, nowIso } from './localDb';
import { guardarConsultaLocal } from './localRepository';
import AvisoActualizacion from './AvisoActualizacion';
import ErrorBoundary from './ErrorBoundary.jsx';
import AlertaCajaPendiente from './componentes/AlertaCajaPendiente.jsx';
import BarraGlobalHerramientas from './componentes/BarraGlobalHerramientas.jsx';
import SelectorPropuestasDiseno from './componentes/SelectorPropuestasDiseno.jsx';
import { safeString, safeNum } from './utilidades.js';
import { hoyISO } from './fichaClinica.js';
import { clasificarSeguimientoPacientes } from './recallOptico.js';
import { textoColaPendiente } from './avisosSync.js';
import { actualizarPagina, tieneTrabajoSinGuardar } from './recarga.js';

import Login from './Login.jsx';
import {
  IconoMarca,
  IconoInicio,
  IconoPedidos,
  IconoCaja,
  IconoAgenda,
  IconoHistorial,
  IconoClinica,
  IconoInventario,
  IconoTarifario,
  IconoAplicaciones,
  IconoSalir,
  IconoBuscar,
  IconoLaboratorio,
  IconoEntregas,
  IconoServicios,
  IconoExamenDia,
  IconoOptotipos,
  IconoRecall,
  IconoColapsar,
  IconoChispa,
} from './componentes/Iconos.jsx';

const Historial = lazy(() => import('./Historial.jsx'));
const Clinica = lazy(() => import('./Clinica.jsx'));
const ExamenesDelDia = lazy(() => import('./ExamenesDelDia.jsx'));
const SeguimientoPacientes = lazy(() => import('./SeguimientoPacientes.jsx'));
const Inventario = lazy(() => import('./Inventario.jsx'));
const Tarifario = lazy(() => import('./Tarifario.jsx'));
const Dashboard = lazy(() => import('./Dashboard.jsx'));
const PedidosLista = lazy(() => import('./PedidosLista.jsx'));
const PedidosForm = lazy(() => import('./PedidosForm.jsx'));
const PanelSincronizacion = lazy(() => import('./PanelSincronizacion.jsx'));
const Caja = lazy(() => import('./Caja.jsx'));
const PagoServicios = lazy(() => import('./PagoServicios.jsx'));
const Aplicaciones = lazy(() => import('./Aplicaciones.jsx'));
const Agenda = lazy(() => import('./Agenda.jsx'));
const OrdenesLaboratorio = lazy(() => import('./OrdenesLaboratorio.jsx'));
const SeguimientoEntregas = lazy(() => import('./SeguimientoEntregas.jsx'));
const OptotiposYPruebas = lazy(() => import('./OptotiposYPruebas.jsx'));
const GuiaVistazo = lazy(() => import('./componentes/GuiaVistazo.jsx'));

const imprimirOrdenTrabajo = (...args) =>
  import('./impresiones').then((modulo) => modulo.imprimirOrdenTrabajo(...args));

const imprimirRecibo = (...args) =>
  import('./impresiones').then((modulo) => modulo.imprimirRecibo(...args));

function CargandoVista() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="bg-white rounded-xl shadow-sm border border-gray-100 p-8 text-center text-sm font-bold text-gray-500"
    >
      Cargando…
    </div>
  );
}

const ETIQUETAS = {
  dashboard: 'Resumen Clínico y Comercial',
  precios: 'Tarifario y Combos',
  inventario: 'Inventario Óptico',
  historial: 'Expedientes de Pacientes',
  nueva_medicion: 'Evaluación Clínica',
  examenes_dia: 'Exámenes del Día',
  seguimiento_pacientes: 'Seguimiento y Recall WhatsApp',
  pedidos_lista: 'Pedidos y Punto de Venta',
  pedidos_form: 'Punto de Venta / Orden',
  caja: 'Caja Diaria y Cortes',
  pago_servicios: 'Pago de Servicios y Gastos',
  aplicaciones: 'Calculadoras Clínicas',
  agenda: 'Agenda de Citas',
  ordenes_lab: 'Taller y Órdenes de Laboratorio',
  seguimiento_entregas: 'Seguimiento de Entregas',
  optotipos_pruebas: 'Optotipos y Pruebas Visuales',
};

function App() {
  const g = useGestor();
  const [menuAbierto, setMenuAbierto] = useState(false);
  const [sidebarColapsado, setSidebarColapsado] = useState(() => {
    try {
      if (typeof window === 'undefined') return false;
      const guardado = window.localStorage.getItem('vermas_sidebar_colapsado');
      if (guardado === '1') return true;
      if (guardado === '0') return false;
      return window.innerWidth >= 1024 && window.innerWidth < 1440;
    } catch {
      return false;
    }
  });
  const [guiaAbierta, setGuiaAbierta] = useState(false);
  const [avisoExamenPendiente, setAvisoExamenPendiente] = useState(null);

  const alternarSidebar = () => {
    setSidebarColapsado((prev) => {
      const sig = !prev;
      try {
        window.localStorage.setItem('vermas_sidebar_colapsado', sig ? '1' : '0');
      } catch {
        /* Silencioso */
      }
      return sig;
    });
  };

  useEffect(() => {
    let activo = true;
    localDb.meta
      .get('guia_vistazo_vista')
      .then((row) => {
        if (activo && !row?.value) {
          setGuiaAbierta(true);
        }
      })
      .catch(() => {});
    return () => {
      activo = false;
    };
  }, []);

  const cerrarGuiaVistazo = () => {
    setGuiaAbierta(false);
    localDb.meta.put({ key: 'guia_vistazo_vista', value: true, updatedAt: nowIso() }).catch(() => {});
  };
  const [busquedaRapida, setBusquedaRapida] = useState('');
  const [buscadorCentralAbierto, setBuscadorCentralAbierto] = useState(false);
  const refBuscadorGlobal = useRef(null);

  const [recuperandoClave, setRecuperandoClave] = useState(() => {
    if (typeof window === 'undefined') return false;
    if (window.location.hash.includes('type=recovery')) {
      sessionStorage.setItem('vermas_cambio_clave', '1');
      return true;
    }
    return sessionStorage.getItem('vermas_cambio_clave') !== null;
  });

  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((evento) => {
      if (evento === 'PASSWORD_RECOVERY') {
        sessionStorage.setItem('vermas_cambio_clave', '1');
        setRecuperandoClave(true);
      }
    });
    return () => subscription?.unsubscribe();
  }, []);

  const vistaActualRef = useRef(g.vistaActual);
  useEffect(() => {
    vistaActualRef.current = g.vistaActual;
  }, [g.vistaActual]);

  useEffect(() => {
    const alPresionar = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        refBuscadorGlobal.current?.focus();
        refBuscadorGlobal.current?.select();
        setBuscadorCentralAbierto(Boolean(refBuscadorGlobal.current?.value.trim()));
        return;
      }
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
      if (vistaActualRef.current === 'optotipos_pruebas') return;
      if (document.querySelector('[role="dialog"], [aria-modal="true"]')) return;
      const objetivo = e.target;
      const esCampoEditable =
        objetivo instanceof HTMLElement &&
        (objetivo.isContentEditable ||
          Boolean(objetivo.closest('input, textarea, select, button, a, summary, [role="textbox"], [role="button"]')));
      const buscadorVisible = Boolean(refBuscadorGlobal.current?.getClientRects().length);
      if (!buscadorVisible || esCampoEditable) return;
      e.preventDefault();
      refBuscadorGlobal.current?.focus();
      refBuscadorGlobal.current?.select();
    };
    window.addEventListener('keydown', alPresionar);
    return () => window.removeEventListener('keydown', alPresionar);
  }, []);

  const [redNavegadorOnline, setRedNavegadorOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setRedNavegadorOnline(true);
    const handleOffline = () => setRedNavegadorOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const esOffline = !redNavegadorOnline || g.syncEstado?.online === false;
  const pendientes = g.syncEstado?.pending || 0;
  const conflictos = g.syncEstado?.conflicts || 0;
  const descartadas = g.syncEstado?.descartadas || 0;
  const fallos = g.syncEstado?.fallos || [];
  const faseSync = g.syncEstado?.phase || 'idle';
  const sincronizando = faseSync === 'syncing';
  const hayErrorSync = faseSync === 'error' && !!g.syncEstado?.lastError;
  const sesionInvalida = !!g.syncEstado?.sesionInvalida;

  const sinSesion = !!g.modoSinConexion || sesionInvalida;

  const detalleCola = descartadas > 0
    ? `${descartadas} se descartaron; revisa el panel de sincronización`
    : esOffline
      ? (pendientes > 0 ? textoColaPendiente(sinSesion) : 'Todo guardado aquí')
      : fallos.length > 0
        ? String(fallos[0].motivo || '').slice(0, 100)
        : 'En cola de salida';

  const historialParcial = !!g.syncEstado?.historialParcial;
  const descargas = g.syncEstado?.historialDescargadas || 0;
  const tope = g.syncEstado?.historialTope || 0;

  const estadoOutbox = sesionInvalida
    ? { texto: 'Sesión expirada', detalle: 'Vuelve a iniciar sesión', clases: 'bg-red-100 text-red-800 border-red-300', icono: '🔑' }
    : fallos.length > 0
    ? { texto: `Rechazadas (${fallos.length})`, detalle: detalleCola, clases: 'bg-red-100 text-red-800 border-red-300', icono: '⛔' }
    : descartadas > 0
    ? { texto: `Descartadas (${descartadas})`, detalle: detalleCola, clases: 'bg-red-100 text-red-800 border-red-300', icono: '🗑' }
    : hayErrorSync
    ? { texto: 'Error al sincronizar', detalle: String(g.syncEstado.lastError).slice(0, 90), clases: 'bg-red-100 text-red-800 border-red-300', icono: '⛔' }
    : conflictos > 0
    ? { texto: 'Conflictos', detalle: `${conflictos} por revisar`, clases: 'bg-amber-100 text-amber-800 border-amber-300', icono: '⚠️' }
    : esOffline
    ? g.modoSinConexion
      ? { texto: 'PIN local', detalle: detalleCola, clases: 'bg-purple-100 text-purple-900 border-purple-300', icono: '🔓' }
      : { texto: 'Sin conexión', detalle: detalleCola, clases: 'bg-slate-800 text-slate-100 border-slate-600', icono: '📴' }
    : sincronizando
    ? { texto: 'Sincronizando...', detalle: pendientes > 0 ? `Pendientes: ${pendientes}` : 'Enviando a la nube', clases: 'bg-blue-100 text-blue-800 border-blue-300', icono: '🔄' }
    : pendientes > 0
    ? { texto: `Pendientes: ${pendientes}`, detalle: detalleCola, clases: 'bg-blue-100 text-blue-800 border-blue-300', icono: '⏳' }
    : historialParcial
    ? { texto: 'Historial parcial', detalle: `Solo ${descargas} de ${tope} consultas`, clases: 'bg-amber-100 text-amber-800 border-amber-300', icono: '⚠️' }
    : { texto: 'Sincronizado', detalle: 'Nube al día', clases: 'bg-emerald-100 text-emerald-800 border-emerald-300', icono: '✅' };

  const [panelSync, setPanelSync] = useState(false);
  const [soloProblemasSync, setSoloProblemasSync] = useState(false);

  const [recargando, setRecargando] = useState(false);
  const recargaAutorizada = useRef(false);

  const dialogoVisible = g.confirmDialog.visible;
  const cancelarConfirmacion = g.cancelarConfirmacion;
  const refDialogo = useRef(null);

  const tieneVentaBorrador = Boolean(g.pedidoSeleccionado && g.vistaActual !== 'pedidos_form');

  const tieneClinicaBorrador = Boolean(
    g.vistaActual !== 'nueva_medicion' &&
      (safeString(g.paciente?.nombre).trim() !== '' ||
        safeString(g.paciente?.cedula).trim() !== '' ||
        safeString(g.paciente?.esfera_od).trim() !== '')
  );

  const tieneInventarioBorrador = Boolean(
    g.vistaActual !== 'inventario' &&
      (g.editandoInvId !== null ||
        safeString(g.nuevoItemInv?.codigo).trim() !== '' ||
        safeString(g.nuevoItemInv?.nombre_accesorio).trim() !== '')
  );

  const tieneTarifarioBorrador = Boolean(
    g.vistaActual !== 'precios' &&
      (g.editandoPrecioId !== null || safeString(g.nuevoPrecio?.rango_medida).trim() !== '')
  );

  let borradorActivo = null;
  if (tieneVentaBorrador) {
    borradorActivo = {
      tipo: 'Venta / Pedido',
      icono: '🛍️',
      color: 'border-indigo-500',
      badge: 'bg-indigo-100 text-indigo-800',
      descripcion: `Venta de ${safeString(g.pedidoSeleccionado?.nombre || 'Paciente')}`,
      recuperar: () => g.setVistaActual('pedidos_form'),
      descartar: () => g.setPedidoSeleccionado(null),
    };
  } else if (tieneClinicaBorrador) {
    borradorActivo = {
      tipo: 'Consulta Clínica',
      icono: '🩺',
      color: 'border-teal-500',
      badge: 'bg-teal-100 text-teal-800',
      descripcion: `Evaluación de ${safeString(g.paciente?.nombre || g.paciente?.cedula || 'Paciente')}`,
      recuperar: () => g.setVistaActual('nueva_medicion'),
      descartar: () => {
        g.setPaciente(g.estadoInicial);
        g.setEditandoId(null);
      },
    };
  } else if (tieneInventarioBorrador) {
    borradorActivo = {
      tipo: 'Inventario',
      icono: '👓',
      color: 'border-purple-500',
      badge: 'bg-purple-100 text-purple-800',
      descripcion: `Producto ${safeString(g.nuevoItemInv?.codigo || g.nuevoItemInv?.nombre_accesorio || 'en edición')}`,
      recuperar: () => g.setVistaActual('inventario'),
      descartar: () => g.cancelarEdicionInventario(),
    };
  } else if (tieneTarifarioBorrador) {
    borradorActivo = {
      tipo: 'Tarifario',
      icono: '🏷️',
      color: 'border-emerald-500',
      badge: 'bg-emerald-100 text-emerald-800',
      descripcion: `Tarifa ${safeString(g.nuevoPrecio?.rango_medida || 'en edición')}`,
      recuperar: () => g.setVistaActual('precios'),
      descartar: () => {
        g.setNuevoPrecio(g.precioInicial);
        g.setEditandoPrecioId(null);
      },
    };
  }

  const trabajoSinGuardar = Boolean(borradorActivo) || tieneTrabajoSinGuardar({
    vistaActual: g.vistaActual,
    pedidoSeleccionado: g.pedidoSeleccionado,
    paciente: g.paciente,
    estadoInicial: g.estadoInicial,
    nuevoItemInv: g.nuevoItemInv,
    editandoInvId: g.editandoInvId,
    nuevoPrecio: g.nuevoPrecio,
    precioInicial: g.precioInicial,
    editandoPrecioId: g.editandoPrecioId,
  });

  useEffect(() => {
    if (!trabajoSinGuardar) return undefined;
    const avisarAntesDeSalir = (evento) => {
      if (recargaAutorizada.current) return;
      evento.preventDefault();
      evento.returnValue = '';
    };
    window.addEventListener('beforeunload', avisarAntesDeSalir);
    return () => window.removeEventListener('beforeunload', avisarAntesDeSalir);
  }, [trabajoSinGuardar]);

  const actualizarLaPagina = async () => {
    if (recargando) return;
    setRecargando(true);
    try {
      const resultado = await actualizarPagina({
        trabajoSinGuardar,
        confirmar: g.confirmar,
        marcarSalidaPermitida: () => {
          recargaAutorizada.current = true;
        },
      });
      if (resultado === 'cancelado') setRecargando(false);
    } catch {
      recargaAutorizada.current = true;
      window.location.reload();
    }
  };

  useEffect(() => {
    const cerrarConEscape = (e) => {
      if (e.key === 'Escape') cancelarConfirmacion();
    };
    if (dialogoVisible) {
      window.addEventListener('keydown', cerrarConEscape);
      return () => window.removeEventListener('keydown', cerrarConEscape);
    }
  }, [dialogoVisible, cancelarConfirmacion]);

  useEffect(() => {
    if (dialogoVisible) refDialogo.current?.focus();
  }, [dialogoVisible]);

  const conteosNav = useMemo(() => {
    const hoy = hoyISO();
    const consultas = Array.isArray(g.historial) ? g.historial : [];
    const ventas = Array.isArray(g.todosLosPedidos) ? g.todosLosPedidos : [];
    const inv = Array.isArray(g.inventario) ? g.inventario : [];

    const examenesHoy = consultas.filter((c) => safeString(c?.fecha).slice(0, 10) === hoy && !c?.archived_at).length;
    let enLab = 0;
    let listosEntrega = 0;
    for (const v of ventas) {
      const est = safeString(v?.estado).trim().toLowerCase();
      if (est === 'anulado') continue;
      if (est === 'en laboratorio') enLab += 1;
      else if (est.includes('listo') || est.includes('terminado')) listosEntrega += 1;
    }
    const stockBajo = inv.filter(
      (i) => i && !i.archived_at && (i.categoria || i.tipo_producto) === 'Accesorio' && safeNum(i.stock) <= 2
    ).length;
    const crm = clasificarSeguimientoPacientes({ historial: consultas, pedidos: ventas, hoy });
    const recallTotal = crm.recallAnual.length + crm.recetasSinCompra.length + crm.adaptacionPostEntrega.length;

    return {
      examenesHoy,
      enLab,
      listosEntrega,
      tallerTotal: enLab + listosEntrega,
      stockBajo,
      recallTotal,
    };
  }, [g.historial, g.todosLosPedidos, g.inventario]);

  const pestanasContextuales = useMemo(() => {
    const v = g.vistaActual;
    if (v === 'historial' || v === 'examenes_dia' || v === 'seguimiento_pacientes') {
      return [
        { id: 'historial', label: 'Expedientes', Icono: IconoHistorial },
        { id: 'examenes_dia', label: 'Exámenes del día', Icono: IconoExamenDia, conteo: conteosNav.examenesHoy },
        { id: 'seguimiento_pacientes', label: 'Seguimiento y Recall', Icono: IconoRecall, conteo: conteosNav.recallTotal },
      ];
    }
    if (v === 'ordenes_lab' || v === 'seguimiento_entregas') {
      return [
        { id: 'ordenes_lab', label: 'Órdenes en Laboratorio', Icono: IconoLaboratorio, conteo: conteosNav.enLab },
        { id: 'seguimiento_entregas', label: 'Listos y Entregas', Icono: IconoEntregas, conteo: conteosNav.listosEntrega },
      ];
    }
    if (v === 'caja' || v === 'pago_servicios') {
      return [
        { id: 'caja', label: 'Caja Diaria y Cortes', Icono: IconoCaja },
        { id: 'pago_servicios', label: 'Pago de Servicios y Gastos', Icono: IconoServicios },
      ];
    }
    if (v === 'inventario' || v === 'precios') {
      return [
        { id: 'inventario', label: 'Inventario de Productos', Icono: IconoInventario, conteo: conteosNav.stockBajo },
        { id: 'precios', label: 'Tarifario y Combos', Icono: IconoTarifario },
      ];
    }
    return null;
  }, [g.vistaActual, conteosNav]);

  if (g.cargandoAuth) {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center p-4">
        <div className="w-10 h-10 border-4 border-teal-600 border-t-transparent rounded-full animate-spin mb-3"></div>
        <p className="text-sm font-bold text-gray-600">Verificando sesión segura...</p>
      </div>
    );
  }

  if (!g.estaAutenticado || recuperandoClave) {
    return (
      <Login
        dispositivo={g.dispositivo}
        entrarSinConexion={g.entrarSinConexion}
        modoSinConexion={g.modoSinConexion}
      />
    );
  }

  const textoFechaCompilacion = (() => {
    if (typeof __BUILD_ID__ === 'undefined') return 'Copia en desarrollo';
    try {
      const timestamp = Number.parseInt(__BUILD_ID__, 36);
      if (Number.isFinite(timestamp)) {
        return `Compilada el ${new Date(timestamp).toLocaleString('es-EC', { dateStyle: 'medium', timeStyle: 'short' })}`;
      }
    } catch {
      /* Silencioso */
    }
    return `Versión (${__BUILD_ID__})`;
  })();

  const totalAtascados = fallos.length + descartadas + conflictos + (esOffline ? 0 : pendientes);

  const irASeccion = (vista) => {
    if (vista === 'inventario') g.cancelarEdicionInventario();
    g.setVistaActual(vista);
    setMenuAbierto(false);
  };

  const ejecutarBusquedaGlobal = (e) => {
    e.preventDefault();
    const q = safeString(busquedaRapida).trim();
    if (!q) return;
    setBuscadorCentralAbierto(false);

    const qMin = q.toLowerCase();
    const coincidenciasPaciente = (g.historial || [])
      .filter((h) => {
        if (!h || safeString(h.nombre).toUpperCase() === 'CONSUMIDOR FINAL') return false;
        return (
          safeString(h.nombre).toLowerCase().includes(qMin) ||
          safeString(h.cedula).toLowerCase().includes(qMin) ||
          safeString(h.telefono).toLowerCase().includes(qMin)
        );
      })
      .sort((a, b) => safeString(b?.fecha).localeCompare(safeString(a?.fecha)));

    if (coincidenciasPaciente.length > 0 && typeof g.cargarParaEditarClinico === 'function') {
      g.cargarParaEditarClinico(coincidenciasPaciente[0]);
      setBusquedaRapida('');
      return;
    }

    g.setBusqueda(q);
    g.setVistaActual('pedidos_lista');
  };

  return (
    <div className="min-h-screen bg-[#f4f7f8] flex relative touch-manipulation">
      <AvisoActualizacion
        hayTrabajoSinGuardar={pendientes > 0 || g.guardando}
        confirmar={g.confirmar}
        permitirSalida={() => {
          recargaAutorizada.current = true;
        }}
      />

      {avisoExamenPendiente && (
        <aside
          aria-live="polite"
          className="fixed bottom-12 right-3 sm:right-6 z-50 bg-slate-900 text-white border border-slate-700 rounded-2xl shadow-2xl p-4 max-w-sm w-full space-y-3"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="text-[10px] font-black uppercase tracking-wider text-amber-400">
                Nueva notificación • Pendiente de examen
              </span>
              <p className="text-sm font-black mt-0.5">
                {safeString(avisoExamenPendiente.nombre)} espera su examen
              </p>
              <p className="text-xs text-slate-300">
                ID: {safeString(avisoExamenPendiente.cedula)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setAvisoExamenPendiente(null)}
              className="text-slate-400 hover:text-white text-xs font-bold p-1"
              aria-label="Cerrar notificación"
            >
              ✕
            </button>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setAvisoExamenPendiente(null)}
              className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold"
            >
              Ahora no
            </button>
            <button
              type="button"
              onClick={() => {
                const pac = avisoExamenPendiente;
                setAvisoExamenPendiente(null);
                if (typeof g.iniciarNuevaConsulta === 'function') {
                  g.iniciarNuevaConsulta(pac);
                } else {
                  g.crearNuevoPaciente();
                  g.setPaciente((prev) => ({ ...prev, ...pac }));
                }
              }}
              className="px-3.5 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-black"
            >
              Iniciar examen
            </button>
          </div>
        </aside>
      )}

      {borradorActivo && (
        <aside
          aria-label="Documento sin guardar minimizado"
          className={`fixed top-16 sm:top-20 right-3 sm:right-6 z-40 bg-white border-2 ${borradorActivo.color} shadow-2xl rounded-xl p-3 sm:p-4 max-w-sm sm:max-w-md transition-all flex items-center justify-between gap-3 text-xs sm:text-sm`}
        >
          <button
            type="button"
            onClick={borradorActivo.recuperar}
            className="flex-1 text-left group cursor-pointer"
            title="Haz clic para volver a abrir el documento"
          >
            <div className="flex items-center gap-1.5 font-black text-gray-900 uppercase tracking-wide">
              <span>{borradorActivo.icono}</span>
              <span className="group-hover:underline">{borradorActivo.tipo} en curso</span>
              <span className={`text-[10px] ${borradorActivo.badge} px-2 py-0.5 rounded-full font-bold ml-1`}>Sin guardar</span>
            </div>
            <p className="text-gray-700 text-xs mt-1 leading-snug">
              Hay cambios en <strong className="text-gray-900">{borradorActivo.descripcion}</strong>. Pulsa aquí para continuar.
            </p>
          </button>
          <button
            type="button"
            onClick={() => {
              g.solicitarConfirmacion(
                `¿Deseas descartar este borrador de ${borradorActivo.tipo}? Los cambios sin guardar se perderán.`,
                borradorActivo.descartar
              );
            }}
            className="text-gray-500 hover:text-red-600 p-1.5 rounded-lg hover:bg-red-50 transition-colors text-base shrink-0"
            title="Descartar borrador"
          >
            🗑️
          </button>
        </aside>
      )}

      {g.toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed top-20 sm:top-24 right-3 sm:right-6 z-50 flex items-center gap-3 px-4 sm:px-6 py-3 sm:py-4 rounded-xl shadow-2xl transition-all max-w-sm sm:max-w-md ${
            g.toast.tipo === 'success' ? 'bg-teal-700 text-white' : g.toast.tipo === 'error' ? 'bg-red-600 text-white' : 'bg-amber-700 text-white'
          }`}
        >
          <span className="text-xl sm:text-2xl" aria-hidden="true">
            {g.toast.tipo === 'success' ? '✅' : g.toast.tipo === 'error' ? '❌' : '⚠️'}
          </span>
          <p className="font-bold text-xs sm:text-sm whitespace-pre-line leading-snug">{g.toast.mensaje}</p>
        </div>
      )}

      {panelSync && (
        <Suspense fallback={null}>
          <PanelSincronizacion
            abierta={panelSync}
            cerrar={() => setPanelSync(false)}
            gestor={g}
            soloProblemas={soloProblemasSync}
          />
        </Suspense>
      )}

      <Suspense fallback={null}>
        <GuiaVistazo
          abierta={guiaAbierta}
          cerrar={cerrarGuiaVistazo}
          onNavegar={(vista) => g.setVistaActual(vista)}
        />
      </Suspense>

      {g.confirmDialog.visible && (
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 px-4 isolate"
          onClick={(e) => e.target === e.currentTarget && g.cancelarConfirmacion()}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="titulo-confirmacion"
            ref={refDialogo}
            tabIndex={-1}
            className="bg-white p-6 sm:p-8 rounded-2xl shadow-2xl max-w-md w-full text-center"
          >
            <div className="text-4xl sm:text-5xl mb-4" aria-hidden="true">⚠️</div>
            <h3 id="titulo-confirmacion" className="text-lg sm:text-xl font-black text-gray-800 mb-6">
              {g.confirmDialog.mensaje}
            </h3>
            <div className="flex gap-3 sm:gap-4 justify-center">
              <button
                type="button"
                onClick={() => g.cancelarConfirmacion()}
                className="flex-1 px-4 py-2.5 sm:py-3 bg-gray-100 text-gray-700 hover:bg-gray-200 rounded-xl font-bold transition-colors"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => g.aceptarConfirmacion()}
                className="flex-1 px-4 py-2.5 sm:py-3 bg-red-600 text-white hover:bg-red-700 rounded-xl font-bold shadow-lg shadow-red-200 transition-colors"
              >
                {g.confirmDialog.textoSi || 'Sí, Continuar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {menuAbierto && (
        <div
          className="fixed inset-0 bg-black/40 z-30 lg:hidden"
          onClick={() => setMenuAbierto(false)}
          aria-hidden="true"
        />
      )}

      <aside
        data-app-sidebar="true"
        className={`fixed lg:sticky top-0 left-0 z-40 h-screen bg-[#0d1522] text-slate-200 border-r border-slate-800/90 flex flex-col justify-between transition-all duration-200 shrink-0 ${
          sidebarColapsado ? 'w-64 lg:w-[76px]' : 'w-64'
        } ${menuAbierto ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
      >
        <div className="p-3.5 space-y-4 overflow-y-auto">
          <div className={`flex items-center ${sidebarColapsado ? 'lg:flex-col lg:gap-2' : 'justify-between'} pb-3 border-b border-slate-800`}>
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-teal-500/15 border border-teal-400/30 text-teal-300 flex items-center justify-center shrink-0">
                <IconoMarca className="w-5 h-5" />
              </div>
              <div className={sidebarColapsado ? 'lg:hidden min-w-0' : 'min-w-0'}>
                <h1 className="font-black text-white text-base tracking-tight leading-none">
                  <button
                    type="button"
                    onClick={actualizarLaPagina}
                    disabled={recargando}
                    title="Actualizar la página (equivale a Ctrl+Shift+R). Si estás escribiendo algo, pregunta antes."
                    aria-label="VER+ ÓPTICA: actualizar la página"
                    className="font-black tracking-tight text-white rounded-md hover:text-teal-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 disabled:opacity-70 disabled:cursor-wait"
                  >
                    {recargando ? 'Actualizando…' : 'VER+ ÓPTICA'}
                  </button>
                </h1>
                <p className="text-[11px] font-semibold text-teal-300/80 mt-0.5 truncate">Suite Clínica y Óptica</p>
              </div>
            </div>

            <button
              type="button"
              onClick={alternarSidebar}
              title={sidebarColapsado ? 'Expandir menú lateral' : 'Contraer menú lateral'}
              aria-label={sidebarColapsado ? 'Expandir menú lateral' : 'Contraer menú lateral'}
              className="hidden lg:inline-flex p-1.5 rounded-lg text-slate-400 hover:text-teal-300 hover:bg-white/10 transition-colors shrink-0"
            >
              <IconoColapsar colapsado={sidebarColapsado} className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setMenuAbierto(false)}
              className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:bg-white/10"
              aria-label="Cerrar menú"
            >
              ✕
            </button>
          </div>

          <nav data-app-sidebar-nav="true" aria-label="Secciones principales" className="space-y-4">
            {/* 1. Principal */}
            <div>
              <p className={`px-2.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-400/90 mb-1 ${sidebarColapsado ? 'lg:hidden' : ''}`}>
                Principal
              </p>
              <button
                type="button"
                title="Inicio y Analítica"
                onClick={() => irASeccion('dashboard')}
                className={`w-full flex items-center ${sidebarColapsado ? 'lg:justify-center lg:px-0' : 'gap-2.5 px-3'} py-2 rounded-xl text-[13px] font-bold transition-all ${
                  g.vistaActual === 'dashboard'
                    ? 'bg-teal-600 text-white shadow-sm shadow-teal-950/50'
                    : 'text-slate-300 hover:bg-white/[0.08] hover:text-white'
                }`}
              >
                <IconoInicio className="w-4 h-4 shrink-0" />
                <span className={sidebarColapsado ? 'lg:hidden' : ''}>Inicio</span>
              </button>
            </div>

            {/* 2. Clínica y Pacientes */}
            <div>
              <p className={`px-2.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-400/90 mb-1 ${sidebarColapsado ? 'lg:hidden' : ''}`}>
                Clínica y Pacientes
              </p>
              <div className="space-y-1">
                <button
                  type="button"
                  title="Agenda de citas"
                  onClick={() => irASeccion('agenda')}
                  className={`w-full flex items-center ${sidebarColapsado ? 'lg:justify-center lg:px-0' : 'gap-2.5 px-3'} py-2 rounded-xl text-[13px] font-bold transition-all ${
                    g.vistaActual === 'agenda'
                      ? 'bg-teal-600 text-white shadow-sm shadow-teal-950/50'
                      : 'text-slate-300 hover:bg-white/[0.08] hover:text-white'
                  }`}
                >
                  <IconoAgenda className="w-4 h-4 shrink-0" />
                  <span className={sidebarColapsado ? 'lg:hidden' : ''}>Agenda</span>
                </button>

                <button
                  type="button"
                  title="Exámenes del día"
                  onClick={() => irASeccion('examenes_dia')}
                  className={`w-full flex items-center ${sidebarColapsado ? 'lg:justify-center lg:px-0' : 'justify-between gap-2 px-3'} py-2 rounded-xl text-[13px] font-bold transition-all ${
                    g.vistaActual === 'examenes_dia'
                      ? 'bg-teal-600 text-white shadow-sm shadow-teal-950/50'
                      : 'text-slate-300 hover:bg-white/[0.08] hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <IconoExamenDia className="w-4 h-4 shrink-0" />
                    <span className={`truncate ${sidebarColapsado ? 'lg:hidden' : ''}`}>Exámenes del día</span>
                  </span>
                  {conteosNav.examenesHoy > 0 && (
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] font-black tabular-nums ${
                        sidebarColapsado ? 'lg:hidden' : ''
                      } ${
                        g.vistaActual === 'examenes_dia'
                          ? 'bg-white/25 text-white'
                          : 'bg-teal-500/20 text-teal-200 border border-teal-400/30'
                      }`}
                    >
                      {conteosNav.examenesHoy}
                    </span>
                  )}
                </button>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    title="Directorio e Historial de Pacientes"
                    onClick={() => irASeccion('historial')}
                    className={`flex-1 flex items-center ${sidebarColapsado ? 'lg:justify-center lg:px-0' : 'gap-2.5 px-3'} py-2 rounded-xl text-[13px] font-bold transition-all ${
                      g.vistaActual === 'historial'
                        ? 'bg-teal-600 text-white shadow-sm shadow-teal-950/50'
                        : 'text-slate-300 hover:bg-white/[0.08] hover:text-white'
                    }`}
                  >
                    <IconoHistorial className="w-4 h-4 shrink-0" />
                    <span className={`truncate ${sidebarColapsado ? 'lg:hidden' : ''}`}>Historial</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      g.crearNuevoPaciente();
                      setMenuAbierto(false);
                    }}
                    title="Registrar nuevo paciente"
                    aria-label="Registrar nuevo paciente"
                    className={`w-8 h-8 rounded-xl bg-white/[0.07] hover:bg-teal-600 text-teal-300 hover:text-white border border-white/10 font-black text-sm flex items-center justify-center shrink-0 transition-colors ${
                      sidebarColapsado ? 'lg:hidden' : ''
                    }`}
                  >
                    +
                  </button>
                </div>

                <button
                  type="button"
                  title="Evaluación y Ficha Clínica"
                  onClick={() => irASeccion('nueva_medicion')}
                  className={`w-full flex items-center ${sidebarColapsado ? 'lg:justify-center lg:px-0' : 'justify-between gap-2 px-3'} py-2 rounded-xl text-[13px] font-bold transition-all ${
                    g.vistaActual === 'nueva_medicion'
                      ? 'bg-emerald-600 text-white shadow-sm shadow-emerald-950/50'
                      : tieneClinicaBorrador
                      ? 'bg-emerald-500/15 text-emerald-200 border border-emerald-400/30 hover:bg-emerald-500/25'
                      : 'text-slate-300 hover:bg-white/[0.08] hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <IconoClinica className="w-4 h-4 shrink-0" />
                    <span className={`truncate ${sidebarColapsado ? 'lg:hidden' : ''}`}>Clínica</span>
                  </span>
                  {tieneClinicaBorrador && (
                    <span className={`w-2 h-2 rounded-full bg-emerald-400 shrink-0 ${sidebarColapsado ? 'lg:hidden' : ''}`} />
                  )}
                </button>

                <button
                  type="button"
                  title="Optotipos y Pruebas Visuales"
                  onClick={() => irASeccion('optotipos_pruebas')}
                  className={`w-full flex items-center ${sidebarColapsado ? 'lg:justify-center lg:px-0' : 'gap-2.5 px-3'} py-2 rounded-xl text-[13px] font-bold transition-all ${
                    g.vistaActual === 'optotipos_pruebas'
                      ? 'bg-teal-600 text-white shadow-sm shadow-teal-950/50'
                      : 'text-slate-300 hover:bg-white/[0.08] hover:text-white'
                  }`}
                >
                  <IconoOptotipos className="w-4 h-4 shrink-0" />
                  <span className={`truncate ${sidebarColapsado ? 'lg:hidden' : ''}`}>Optotipos y Pruebas</span>
                </button>

                <button
                  type="button"
                  title="Seguimiento y Recall por WhatsApp"
                  onClick={() => irASeccion('seguimiento_pacientes')}
                  className={`w-full flex items-center ${sidebarColapsado ? 'lg:justify-center lg:px-0' : 'justify-between gap-2 px-3'} py-2 rounded-xl text-[13px] font-bold transition-all ${
                    g.vistaActual === 'seguimiento_pacientes'
                      ? 'bg-teal-600 text-white shadow-sm shadow-teal-950/50'
                      : 'text-slate-300 hover:bg-white/[0.08] hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <IconoRecall className="w-4 h-4 shrink-0" />
                    <span className={`truncate ${sidebarColapsado ? 'lg:hidden' : ''}`}>Recall WhatsApp</span>
                  </span>
                  {conteosNav.recallTotal > 0 && (
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] font-black tabular-nums ${
                        sidebarColapsado ? 'lg:hidden' : ''
                      } ${
                        g.vistaActual === 'seguimiento_pacientes'
                          ? 'bg-white/25 text-white'
                          : 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/30'
                      }`}
                    >
                      {conteosNav.recallTotal}
                    </span>
                  )}
                </button>
              </div>
            </div>

            {/* 3. Ventas y Taller */}
            <div>
              <p className={`px-2.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-400/90 mb-1 ${sidebarColapsado ? 'lg:hidden' : ''}`}>
                Ventas y Taller
              </p>
              <div className="space-y-1">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    title="Pedidos y Punto de Venta"
                    onClick={() => irASeccion('pedidos_lista')}
                    className={`flex-1 flex items-center ${sidebarColapsado ? 'lg:justify-center lg:px-0' : 'gap-2.5 px-3'} py-2 rounded-xl text-[13px] font-bold transition-all ${
                      g.vistaActual.includes('pedido')
                        ? 'bg-teal-600 text-white shadow-sm shadow-teal-950/50'
                        : 'text-slate-300 hover:bg-white/[0.08] hover:text-white'
                    }`}
                  >
                    <IconoPedidos className="w-4 h-4 shrink-0" />
                    <span className={`truncate ${sidebarColapsado ? 'lg:hidden' : ''}`}>Pedidos / POS</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      g.crearVentaDirecta();
                      setMenuAbierto(false);
                    }}
                    title="Nueva venta rápida"
                    aria-label="Nueva venta rápida"
                    className={`w-8 h-8 rounded-xl bg-white/[0.07] hover:bg-teal-600 text-teal-300 hover:text-white border border-white/10 font-black text-sm flex items-center justify-center shrink-0 transition-colors ${
                      sidebarColapsado ? 'lg:hidden' : ''
                    }`}
                  >
                    +
                  </button>
                </div>

                <button
                  type="button"
                  title="Órdenes de Laboratorio"
                  onClick={() => irASeccion('ordenes_lab')}
                  className={`w-full flex items-center ${sidebarColapsado ? 'lg:justify-center lg:px-0' : 'justify-between gap-2 px-3'} py-2 rounded-xl text-[13px] font-bold transition-all ${
                    g.vistaActual === 'ordenes_lab'
                      ? 'bg-teal-600 text-white shadow-sm shadow-teal-950/50'
                      : 'text-slate-300 hover:bg-white/[0.08] hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <IconoLaboratorio className="w-4 h-4 shrink-0" />
                    <span className={`truncate ${sidebarColapsado ? 'lg:hidden' : ''}`}>Órdenes Lab</span>
                  </span>
                  {conteosNav.enLab > 0 && (
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] font-black tabular-nums ${
                        sidebarColapsado ? 'lg:hidden' : ''
                      } ${
                        g.vistaActual === 'ordenes_lab'
                          ? 'bg-white/25 text-white'
                          : 'bg-amber-500/20 text-amber-200 border border-amber-400/30'
                      }`}
                    >
                      {conteosNav.enLab}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  title="Seguimiento de Entregas"
                  onClick={() => irASeccion('seguimiento_entregas')}
                  className={`w-full flex items-center ${sidebarColapsado ? 'lg:justify-center lg:px-0' : 'justify-between gap-2 px-3'} py-2 rounded-xl text-[13px] font-bold transition-all ${
                    g.vistaActual === 'seguimiento_entregas'
                      ? 'bg-teal-600 text-white shadow-sm shadow-teal-950/50'
                      : 'text-slate-300 hover:bg-white/[0.08] hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <IconoEntregas className="w-4 h-4 shrink-0" />
                    <span className={`truncate ${sidebarColapsado ? 'lg:hidden' : ''}`}>Entregas</span>
                  </span>
                  {conteosNav.listosEntrega > 0 && (
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] font-black tabular-nums ${
                        sidebarColapsado ? 'lg:hidden' : ''
                      } ${
                        g.vistaActual === 'seguimiento_entregas'
                          ? 'bg-white/25 text-white'
                          : 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/30'
                      }`}
                    >
                      {conteosNav.listosEntrega}
                    </span>
                  )}
                </button>
              </div>
            </div>

            {/* 4. Catálogo y Finanzas */}
            <div>
              <p className={`px-2.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-400/90 mb-1 ${sidebarColapsado ? 'lg:hidden' : ''}`}>
                Catálogo y Finanzas
              </p>
              <div className="space-y-1">
                <button
                  type="button"
                  title="Inventario de Armazones y Accesorios"
                  onClick={() => irASeccion('inventario')}
                  className={`w-full flex items-center ${sidebarColapsado ? 'lg:justify-center lg:px-0' : 'justify-between gap-2 px-3'} py-2 rounded-xl text-[13px] font-bold transition-all ${
                    g.vistaActual === 'inventario'
                      ? 'bg-teal-600 text-white shadow-sm shadow-teal-950/50'
                      : 'text-slate-300 hover:bg-white/[0.08] hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <IconoInventario className="w-4 h-4 shrink-0" />
                    <span className={`truncate ${sidebarColapsado ? 'lg:hidden' : ''}`}>Inventario</span>
                  </span>
                  {conteosNav.stockBajo > 0 && (
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] font-black tabular-nums ${
                        sidebarColapsado ? 'lg:hidden' : ''
                      } ${
                        g.vistaActual === 'inventario'
                          ? 'bg-white/25 text-white'
                          : 'bg-rose-500/25 text-rose-200 border border-rose-400/30'
                      }`}
                    >
                      {conteosNav.stockBajo}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  title="Tarifario y Combos Promocionales"
                  onClick={() => irASeccion('precios')}
                  className={`w-full flex items-center ${sidebarColapsado ? 'lg:justify-center lg:px-0' : 'gap-2.5 px-3'} py-2 rounded-xl text-[13px] font-bold transition-all ${
                    g.vistaActual === 'precios'
                      ? 'bg-teal-600 text-white shadow-sm shadow-teal-950/50'
                      : 'text-slate-300 hover:bg-white/[0.08] hover:text-white'
                  }`}
                >
                  <IconoTarifario className="w-4 h-4 shrink-0" />
                  <span className={`truncate ${sidebarColapsado ? 'lg:hidden' : ''}`}>Tarifario</span>
                </button>

                <button
                  type="button"
                  title="Caja Diaria y Cortes"
                  onClick={() => irASeccion('caja')}
                  className={`w-full flex items-center ${sidebarColapsado ? 'lg:justify-center lg:px-0' : 'gap-2.5 px-3'} py-2 rounded-xl text-[13px] font-bold transition-all ${
                    g.vistaActual === 'caja'
                      ? 'bg-teal-600 text-white shadow-sm shadow-teal-950/50'
                      : 'text-slate-300 hover:bg-white/[0.08] hover:text-white'
                  }`}
                >
                  <IconoCaja className="w-4 h-4 shrink-0" />
                  <span className={sidebarColapsado ? 'lg:hidden' : ''}>Caja</span>
                </button>

                <button
                  type="button"
                  title="Pago de Servicios y Gastos"
                  onClick={() => irASeccion('pago_servicios')}
                  className={`w-full flex items-center ${sidebarColapsado ? 'lg:justify-center lg:px-0' : 'gap-2.5 px-3'} py-2 rounded-xl text-[13px] font-bold transition-all ${
                    g.vistaActual === 'pago_servicios'
                      ? 'bg-teal-600 text-white shadow-sm shadow-teal-950/50'
                      : 'text-slate-300 hover:bg-white/[0.08] hover:text-white'
                  }`}
                >
                  <IconoServicios className="w-4 h-4 shrink-0" />
                  <span className={`truncate ${sidebarColapsado ? 'lg:hidden' : ''}`}>Pago de servicios</span>
                </button>

                <button
                  type="button"
                  title="Aplicaciones y Calculadoras Clínicas"
                  onClick={() => irASeccion('aplicaciones')}
                  className={`w-full flex items-center ${sidebarColapsado ? 'lg:justify-center lg:px-0' : 'gap-2.5 px-3'} py-2 rounded-xl text-[13px] font-bold transition-all ${
                    g.vistaActual === 'aplicaciones'
                      ? 'bg-teal-600 text-white shadow-sm shadow-teal-950/50'
                      : 'text-slate-300 hover:bg-white/[0.08] hover:text-white'
                  }`}
                >
                  <IconoAplicaciones className="w-4 h-4 shrink-0" />
                  <span className={`truncate ${sidebarColapsado ? 'lg:hidden' : ''}`}>Aplicaciones</span>
                </button>
              </div>
            </div>
          </nav>
        </div>

        <div data-sidebar-footer="true" className="p-3.5 border-t border-slate-800 space-y-2 bg-[#090f1a]">
          <div className={`flex items-center justify-between gap-2 ${sidebarColapsado ? 'lg:justify-center' : ''}`}>
            <span
              className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wide border ${
                g.esAdmin
                  ? 'bg-teal-500/15 text-teal-200 border-teal-400/30'
                  : 'bg-white/10 text-slate-300 border-white/15'
              }`}
              title={
                g.esAdmin
                  ? 'Administrador: puede gestionar inventario, precios, reembolsos y borrar pacientes.'
                  : 'Personal: trabajo diario. Las acciones de administrador quedan bloqueadas.'
              }
            >
              {sidebarColapsado ? (g.esAdmin ? 'ADM' : 'PER') : g.esAdmin ? 'Admin' : 'Personal'}
            </span>
            <span
              onClick={() => {
                if (typeof __BUILD_ID__ !== 'undefined') {
                  navigator.clipboard?.writeText(String(__BUILD_ID__));
                }
              }}
              title={`Versión: ${typeof __BUILD_ID__ === 'undefined' ? 'DEV' : __BUILD_ID__} (${textoFechaCompilacion}). Clic para copiar.`}
              className={`text-[10px] font-mono text-slate-500 hover:text-slate-300 cursor-pointer ${
                sidebarColapsado ? 'lg:hidden' : ''
              }`}
            >
              v·{typeof __BUILD_ID__ === 'undefined' ? 'DEV' : String(__BUILD_ID__).slice(0, 6)}
            </span>
          </div>

          <button
            type="button"
            title="Guía rápida interactiva"
            onClick={() => {
              setGuiaAbierta(true);
              setMenuAbierto(false);
            }}
            className="w-full px-3 py-2 rounded-xl text-xs font-bold bg-white/[0.06] text-slate-200 hover:bg-white/[0.12] border border-white/10 transition-all flex items-center justify-center gap-1.5"
          >
            <IconoChispa className="w-3.5 h-3.5 text-teal-400 shrink-0" />
            <span className={sidebarColapsado ? 'lg:hidden' : ''}>Guía interactiva</span>
          </button>

          <button
            type="button"
            title="Cerrar sesión"
            onClick={g.cerrarSesion}
            className="w-full px-3 py-2 rounded-xl text-xs font-bold bg-rose-500/15 text-rose-300 hover:bg-rose-500/25 border border-rose-400/25 transition-all flex items-center justify-center gap-1.5"
          >
            <IconoSalir className="w-4 h-4 shrink-0" />
            <span className={sidebarColapsado ? 'lg:hidden' : ''}>Cerrar sesión</span>
          </button>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
        <SelectorPropuestasDiseno />
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-slate-200 px-3 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMenuAbierto(true)}
              className="lg:hidden p-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100 font-bold"
              aria-label="Abrir menú"
            >
              ☰
            </button>
            <h2 className="text-base sm:text-lg font-black text-slate-900">
              {ETIQUETAS[g.vistaActual] || g.vistaActual}
            </h2>
          </div>

          <form onSubmit={ejecutarBusquedaGlobal} className="hidden md:flex items-center flex-1 max-w-sm mx-4">
            <div className="relative w-full">
              <input
                ref={refBuscadorGlobal}
                type="search"
                value={busquedaRapida}
                onChange={(e) => {
                  const valor = e.target.value;
                  setBusquedaRapida(valor);
                  setBuscadorCentralAbierto(Boolean(valor.trim()));
                }}
                placeholder="Buscar módulo, pedido o cliente… (Ctrl+K)"
                aria-label="Búsqueda rápida de módulos, pedidos o clientes"
                className="w-full pl-9 pr-3 py-1.5 bg-slate-100 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 outline-none focus:bg-white focus:ring-2 focus:ring-teal-500"
              />
              <IconoBuscar className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            </div>
          </form>

          <div className="flex items-center gap-2">
            <BarraGlobalHerramientas
              historial={g.historial}
              pedidos={g.todosLosPedidos}
              busquedaCentral={busquedaRapida}
              abiertoBuscadorCentral={buscadorCentralAbierto}
              onCerrarBuscadorCentral={() => setBuscadorCentralAbierto(false)}
              onBuscarPedidoCliente={(q) => {
                const qMin = safeString(q).trim().toLowerCase();
                const coincidencia = (g.historial || [])
                  .filter((h) => h && safeString(h.nombre).toUpperCase() !== 'CONSUMIDOR FINAL')
                  .find(
                    (h) =>
                      safeString(h.nombre).toLowerCase().includes(qMin) ||
                      safeString(h.cedula).toLowerCase().includes(qMin)
                  );
                if (coincidencia && typeof g.cargarParaEditarClinico === 'function') {
                  g.cargarParaEditarClinico(coincidencia);
                  return;
                }
                g.setBusqueda(q);
                g.setVistaActual('pedidos_lista');
              }}
              onNavegar={g.setVistaActual}
              onAbrirPedido={g.abrirPedido}
              onCargarClinico={g.cargarParaEditarClinico}
            />

            <button
              type="button"
              onClick={() => {
                setSoloProblemasSync(totalAtascados > 0);
                setPanelSync(true);
              }}
              title={
                historialParcial
                  ? `Este equipo tiene ${descargas} de ${tope} consultas descargadas.`
                  : 'Abrir el estado de sincronización.'
              }
              className={`flex items-center gap-2 px-3 py-1.5 rounded-full border text-xs font-black shadow-xs transition-colors ${estadoOutbox.clases} ${
                sincronizando ? 'animate-pulse' : ''
              }`}
            >
              <span>{estadoOutbox.icono}</span>
              <span className="leading-tight text-left">
                <span className="block">{estadoOutbox.texto}</span>
                <span className="block text-[10px] font-bold">{estadoOutbox.detalle}</span>
              </span>
            </button>

            {totalAtascados > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSoloProblemasSync(true);
                  setPanelSync(true);
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-red-300 bg-red-100 text-red-800 text-xs font-black shadow-xs hover:bg-red-200 transition-colors"
              >
                <span aria-hidden="true">⚠️</span>
                <span>Resolver ({totalAtascados})</span>
              </button>
            )}
          </div>
        </header>

        <AlertaCajaPendiente onIrACaja={() => g.setVistaActual('caja')} />

        <main id="contenido" className="flex-1 p-3 sm:p-6 pb-24 lg:pb-8 max-w-[1440px] w-full mx-auto space-y-4 sm:space-y-5">
          {pestanasContextuales && (
            <nav
              aria-label="Subsecciones del módulo"
              className="bg-white rounded-2xl border border-slate-200/90 p-1.5 shadow-2xs flex flex-wrap gap-1.5 items-center"
            >
              {pestanasContextuales.map((tab) => {
                const TabIcono = tab.Icono;
                const activa = g.vistaActual === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => irASeccion(tab.id)}
                    className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      activa
                        ? 'bg-teal-700 text-white shadow-xs'
                        : 'text-slate-600 hover:text-teal-900 hover:bg-teal-50/60'
                    }`}
                  >
                    <TabIcono className="w-3.5 h-3.5 shrink-0" />
                    <span>{tab.label}</span>
                    {tab.conteo > 0 && (
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[10px] font-black tabular-nums ${
                          activa ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {tab.conteo}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          )}

          <ErrorBoundary etiqueta={ETIQUETAS[g.vistaActual] || g.vistaActual} clave={g.vistaActual}>
            <Suspense fallback={<CargandoVista />}>
              {g.vistaActual === 'dashboard' && (
                <Dashboard
                  stats={g.stats}
                  historial={g.historial}
                  pedidos={g.todosLosPedidos}
                  inventario={g.inventario}
                  onIrA={g.setVistaActual}
                  onNuevaConsulta={(datosPrellenados) => {
                    g.crearNuevoPaciente();
                    if (datosPrellenados) {
                      g.setPaciente((prev) => ({
                        ...prev,
                        ...datosPrellenados,
                      }));
                    }
                  }}
                  onVentaDirecta={(datosVenta) => {
                    g.crearVentaDirecta();
                    if (datosVenta && typeof datosVenta === 'object') {
                      g.setPedidoSeleccionado((prev) =>
                        prev
                          ? {
                              ...prev,
                              ...datosVenta,
                              pedido_id: prev.pedido_id,
                              _nueva_venta: true,
                            }
                          : prev
                      );
                    }
                  }}
                  onAbrirPedido={g.abrirPedido}
                  onRegistrarPacienteRapido={async (datosPaciente, destino) => {
                    const res = await guardarConsultaLocal({
                      patient: datosPaciente,
                      consultation: {
                        fecha: datosPaciente?.fecha,
                        notas_clinicas: datosPaciente?.notas_clinicas || null,
                      },
                    });
                    await g.obtenerDatos({ sync: false });
                    void g.sincronizarAhora({ pull: false });
                    if (destino === 'pendiente_examen') {
                      setAvisoExamenPendiente({ ...datosPaciente, ...res });
                    }
                    return res;
                  }}
                />
              )}
              {g.vistaActual === 'precios' && (
                <Tarifario
                  nuevoPrecio={g.nuevoPrecio}
                  setNuevoPrecio={g.setNuevoPrecio}
                  precioInicial={g.precioInicial}
                  editandoPrecioId={g.editandoPrecioId}
                  setEditandoPrecioId={g.setEditandoPrecioId}
                  manejarCambioPrecio={g.manejarCambioPrecio}
                  guardarPrecio={g.guardarPrecio}
                  guardarCombo={g.guardarCombo}
                  busquedaPrecio={g.busquedaPrecio}
                  setBusquedaPrecio={g.setBusquedaPrecio}
                  listaPreciosFiltrada={g.listaPreciosFiltrada}
                  listaPrecios={g.listaPrecios}
                  cargarParaEditarPrecio={g.cargarParaEditarPrecio}
                  eliminarPrecio={g.eliminarPrecio}
                  esAdmin={g.esAdmin}
                />
              )}
              {g.vistaActual === 'inventario' && (
                <Inventario
                  inventario={g.inventario}
                  nuevoItemInv={g.nuevoItemInv}
                  editandoInvId={g.editandoInvId}
                  cargandoImagen={g.cargandoImagen}
                  manejarCambioInv={g.manejarCambioInv}
                  setImagenSeleccionada={g.setImagenSeleccionada}
                  guardarItemInventario={g.guardarItemInventario}
                  cancelarEdicionInventario={g.cancelarEdicionInventario}
                  cargarParaEditarInventario={g.cargarParaEditarInventario}
                  eliminarItemInventario={g.eliminarItemInventario}
                  esAdmin={g.esAdmin}
                />
              )}
              {g.vistaActual === 'historial' && (
                <Historial
                  historialReciente={g.historial}
                  enviarWhatsApp={g.enviarWhatsApp}
                  cargarParaEditarClinico={g.cargarParaEditarClinico}
                  iniciarNuevaConsulta={g.iniciarNuevaConsulta}
                  recuperarVersionClinica={g.recuperarVersionClinica}
                  borrarHistoriaClinica={g.borrarHistoriaClinica}
                  archivarConsultaPuntual={g.archivarConsultaPuntual}
                  abrirPedido={g.abrirPedido}
                  confirmarAccion={g.solicitarConfirmacion}
                  crearNuevoPaciente={g.crearNuevoPaciente}
                  onNuevaVentaPaciente={(pac) => {
                    g.crearVentaDirecta();
                    g.setPedidoSeleccionado((prev) =>
                      prev
                        ? {
                            ...prev,
                            patient_id: pac?.patient_id || pac?.id || '',
                            paciente_id: pac?.paciente_id || pac?.patient_id || pac?.id || '',
                            cedula: pac?.cedula || '',
                            nombre: pac?.nombre || '',
                            telefono: pac?.telefono || '',
                            correo: pac?.correo || '',
                          }
                        : prev
                    );
                  }}
                  onAgendarCitaPaciente={() => g.setVistaActual('agenda')}
                  esAdmin={g.esAdmin}
                />
              )}
              {g.vistaActual === 'examenes_dia' && (
                <ExamenesDelDia
                  historial={g.historial}
                  pacienteBorrador={g.paciente}
                  onRetomarBorrador={() => g.setVistaActual('nueva_medicion')}
                  onDescartarBorrador={async (_motivo, regPendiente) => {
                    if (regPendiente && typeof g.archivarConsultaPuntual === 'function') {
                      await g.archivarConsultaPuntual(regPendiente);
                    } else {
                      g.setPaciente(g.estadoInicial);
                      g.setEditandoId(null);
                    }
                  }}
                  onIniciarExamenPaciente={(pac) => {
                    g.iniciarNuevaConsulta(pac);
                  }}
                  onNuevoExamen={g.crearNuevoPaciente}
                  onImportarExamenesLote={async (lista) => {
                    for (const item of lista) {
                      await guardarConsultaLocal({
                        patient: {
                          cedula: item.cedula,
                          nombre: item.nombre,
                          telefono: item.telefono || '',
                          correo: item.correo || '',
                          fecha_nacimiento: item.fecha_nacimiento || '',
                        },
                        consultation: {
                          fecha: item.fecha,
                          esfera_od: item.esfera_od || null,
                          cilindro_od: item.cilindro_od || null,
                          eje_od: item.eje_od || null,
                          adicion_od: item.adicion_od || null,
                          dnp_od: item.dnp_od || null,
                          esfera_oi: item.esfera_oi || null,
                          cilindro_oi: item.cilindro_oi || null,
                          eje_oi: item.eje_oi || null,
                          adicion_oi: item.adicion_oi || null,
                          dnp_oi: item.dnp_oi || null,
                          notas_clinicas: item.notas_clinicas || 'Importado desde CSV',
                        },
                      });
                    }
                    await g.obtenerDatos({ sync: false });
                    void g.sincronizarAhora({ pull: false });
                  }}
                />
              )}
              {g.vistaActual === 'nueva_medicion' && (
                <Clinica
                  paciente={g.paciente}
                  setPaciente={g.setPaciente}
                  estadoInicial={g.estadoInicial}
                  editandoId={g.editandoId}
                  setEditandoId={g.setEditandoId}
                  guardarPacienteClinico={g.guardarPacienteClinico}
                  manejarCambio={g.manejarCambio}
                  edadActual={g.edadActual}
                  claseInputRef={g.claseInputRef}
                  historial={g.historial}
                  cedulasArchivadas={g.cedulasArchivadas}
                  guardando={g.guardando}
                  intentosGuardado={g.intentosGuardado}
                />
              )}
              {g.vistaActual === 'pedidos_lista' && (
                <PedidosLista
                  crearVentaDirecta={g.crearVentaDirecta}
                  busqueda={g.busqueda}
                  setBusqueda={g.setBusqueda}
                  pedidosFiltrados={g.pedidosFiltrados}
                  imprimirRecibo={imprimirRecibo}
                  imprimirOrdenTrabajo={imprimirOrdenTrabajo}
                  cancelarPedido={g.cancelarPedido}
                  abrirPedido={g.abrirPedido}
                  refrescarDatos={g.obtenerDatos}
                  esAdmin={g.esAdmin}
                  sinSesion={sinSesion}
                  confirmar={g.confirmar}
                  onIrACaja={() => g.setVistaActual('caja')}
                />
              )}
              {g.vistaActual === 'pedidos_form' && g.pedidoSeleccionado && (
                <PedidosForm
                  pedidoSeleccionado={g.pedidoSeleccionado}
                  setPedidoSeleccionado={g.setPedidoSeleccionado}
                  setVistaActual={g.setVistaActual}
                  guardarPedido={g.guardarPedido}
                  manejarCambioPedido={g.manejarCambioPedido}
                  cambiarMedicionPedido={g.cambiarMedicionPedido}
                  medidasPaciente={g.medidasPaciente}
                  inventario={g.inventario}
                  listaPrecios={g.listaPrecios}
                  accesorioOriginalId={g.accesorioOriginalId}
                  forzarRecalculo={g.forzarRecalculo}
                  confirmarAccion={g.solicitarConfirmacion}
                />
              )}
              {g.vistaActual === 'caja' && (
                <Caja pedidos={g.todosLosPedidos} confirmar={g.confirmar} onIrACaja={() => g.setVistaActual('caja')} />
              )}
              {g.vistaActual === 'pago_servicios' && (
                <PagoServicios usuarioCorreo={g.usuarioCorreo || ''} confirmar={g.confirmar} onIrACaja={() => g.setVistaActual('caja')} />
              )}
              {g.vistaActual === 'aplicaciones' && <Aplicaciones />}
              {g.vistaActual === 'agenda' && (
                <Agenda
                  confirmar={g.confirmar}
                  historial={g.historial}
                  onRegistrarPacienteRapido={async (datosPaciente) => {
                    const res = await guardarConsultaLocal({
                      patient: datosPaciente,
                      consultation: {
                        fecha: datosPaciente?.fecha,
                        notas_clinicas: datosPaciente?.notas_clinicas || null,
                      },
                    });
                    await g.obtenerDatos({ sync: false });
                    void g.sincronizarAhora({ pull: false });
                    return res;
                  }}
                  onIrAExamenPaciente={(datosPac) => {
                    const cedulaObj = safeString(datosPac?.cedula).trim().toUpperCase();
                    const consultaEnBlanco = cedulaObj
                      ? (g.historial || []).find(
                          (h) =>
                            safeString(h?.cedula).trim().toUpperCase() === cedulaObj &&
                            !safeString(h?.esfera_od).trim() &&
                            !safeString(h?.esfera_oi).trim() &&
                            !safeString(h?.pedido_id).trim()
                        )
                      : null;
                    if (consultaEnBlanco && typeof g.cargarParaEditarClinico === 'function') {
                      g.cargarParaEditarClinico(consultaEnBlanco);
                      return;
                    }
                    g.crearNuevoPaciente();
                    g.setPaciente((prev) => ({
                      ...prev,
                      ...datosPac,
                    }));
                  }}
                  onEliminarPacienteRapido={async (cedulaPac) => {
                    if (typeof g.archivarConsultaPuntual === 'function') {
                      const enc = (g.historial || []).find((h) => h.cedula === cedulaPac);
                      if (enc) await g.archivarConsultaPuntual(enc);
                    }
                  }}
                />
              )}
              {g.vistaActual === 'ordenes_lab' && (
                <OrdenesLaboratorio
                  pedidos={g.todosLosPedidos}
                  historial={g.historial}
                  abrirPedido={g.abrirPedido}
                  imprimirOrdenTrabajo={imprimirOrdenTrabajo}
                  refrescarDatos={g.obtenerDatos}
                  crearVentaDirecta={g.crearVentaDirecta}
                  onCrearOrdenRepuesto={(ordenOrigen) => {
                    const folioRef = ordenOrigen?._tecnico?.folioLab || ordenOrigen?._ordenId || ordenOrigen?.pedido_id || '';
                    const ventaRepuesto = {
                      ...g.estadoInicial,
                      pedido_id: createUuid(),
                      _nueva_venta: true,
                      patient_id: ordenOrigen?.patient_id || ordenOrigen?.paciente_id || '',
                      paciente_id: ordenOrigen?.paciente_id || ordenOrigen?.patient_id || '',
                      cedula: ordenOrigen?.cedula || '',
                      nombre: ordenOrigen?.nombre || '',
                      telefono: ordenOrigen?.telefono || '',
                      correo: ordenOrigen?.correo || '',
                      esfera_od: ordenOrigen?.esfera_od || '',
                      cilindro_od: ordenOrigen?.cilindro_od || '',
                      eje_od: ordenOrigen?.eje_od || '',
                      adicion_od: ordenOrigen?.adicion_od || '',
                      dnp_od: ordenOrigen?.dnp_od || '',
                      altura_od: ordenOrigen?.altura_od || '',
                      esfera_oi: ordenOrigen?.esfera_oi || '',
                      cilindro_oi: ordenOrigen?.cilindro_oi || '',
                      eje_oi: ordenOrigen?.eje_oi || '',
                      adicion_oi: ordenOrigen?.adicion_oi || '',
                      dnp_oi: ordenOrigen?.dnp_oi || '',
                      altura_oi: ordenOrigen?.altura_oi || '',
                      codigo_armazon: ordenOrigen?.codigo_armazon || '',
                      tipo_armazon: ordenOrigen?.tipo_armazon || '',
                      tipo_lente: ordenOrigen?.tipo_lente || '',
                      material_lente: ordenOrigen?.material_lente || '',
                      tratam_ninguno: ordenOrigen?.tratam_ninguno || 'SI',
                      tratam_ar: ordenOrigen?.tratam_ar || 'NO',
                      tratam_ar_azul: ordenOrigen?.tratam_ar_azul || 'NO',
                      tratam_azul: ordenOrigen?.tratam_azul || 'NO',
                      tratam_tinturado: ordenOrigen?.tratam_tinturado || 'NO',
                      tratam_foto: ordenOrigen?.tratam_foto || 'NO',
                      tratam_trans: ordenOrigen?.tratam_trans || 'NO',
                      venta: '0',
                      abono: '0',
                      descuento: '0',
                      estado: 'En laboratorio',
                      notas: `ORDEN DE REPUESTO DE ${folioRef}`.trim(),
                    };
                    g.setPedidoSeleccionado(ventaRepuesto);
                    g.setVistaActual('pedidos_form');
                  }}
                />
              )}
              {g.vistaActual === 'seguimiento_entregas' && (
                <SeguimientoEntregas
                  pedidos={g.todosLosPedidos}
                  abrirPedido={g.abrirPedido}
                  imprimirOrdenTrabajo={imprimirOrdenTrabajo}
                  refrescarDatos={g.obtenerDatos}
                />
              )}
              {g.vistaActual === 'optotipos_pruebas' && <OptotiposYPruebas />}
              {g.vistaActual === 'seguimiento_pacientes' && (
                <SeguimientoPacientes
                  historial={g.historial}
                  pedidos={g.todosLosPedidos}
                  onIniciarConsulta={g.iniciarNuevaConsulta}
                  onAbrirPedido={g.abrirPedido}
                  onIrAAgenda={() => g.setVistaActual('agenda')}
                />
              )}
            </Suspense>
          </ErrorBoundary>
        </main>

        {/* Barra de navegación rápida inferior en móvil / tablet vertical */}
        <nav
          aria-label="Acceso rápido móvil"
          className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur border-t border-slate-200 px-2 py-1.5 pb-safe grid grid-cols-5 gap-1 shadow-[0_-4px_16px_rgba(15,23,42,0.06)]"
        >
          {[
            { id: 'dashboard', label: 'Inicio', Icono: IconoInicio, activa: g.vistaActual === 'dashboard' },
            { id: 'agenda', label: 'Agenda', Icono: IconoAgenda, activa: g.vistaActual === 'agenda' },
            {
              id: 'historial',
              label: 'Pacientes',
              Icono: IconoHistorial,
              activa: ['historial', 'examenes_dia', 'seguimiento_pacientes', 'nueva_medicion'].includes(g.vistaActual),
            },
            {
              id: 'pedidos_lista',
              label: 'Ventas',
              Icono: IconoPedidos,
              activa: g.vistaActual.includes('pedido') || g.vistaActual === 'ordenes_lab' || g.vistaActual === 'seguimiento_entregas',
            },
          ].map((item) => {
            const MovIcon = item.Icono;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => irASeccion(item.id)}
                className={`flex flex-col items-center justify-center py-1 rounded-xl text-[10px] font-bold transition-colors ${
                  item.activa ? 'text-teal-700 bg-teal-50/80' : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <MovIcon className="w-4 h-4 mb-0.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setMenuAbierto(true)}
            className="flex flex-col items-center justify-center py-1 rounded-xl text-[10px] font-bold text-slate-500 hover:text-slate-900"
          >
            <span className="text-sm leading-none mb-0.5">☰</span>
            <span>Más</span>
          </button>
        </nav>
      </div>
    </div>
  );
}

export default App;