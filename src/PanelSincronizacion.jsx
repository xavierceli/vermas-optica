// ---------------------------------------------------------------------------
// PANEL DE SINCRONIZACION Y RESOLUCION DE PROBLEMAS
// ---------------------------------------------------------------------------
import { useState, useEffect, useCallback, useRef } from 'react';
import RespaldoDatos from './RespaldoDatos.jsx';
import AccesoSinConexion from './AccesoSinConexion.jsx';
import CopiaMensualFotos from './CopiaMensualFotos.jsx';
import DiagnosticoPanel from './DiagnosticoPanel.jsx';
import { resumenTiempoReal } from './tiempoRealResumen.js';
import { CATEGORIAS_CONFLICTO, resumirConflictos } from './conflictos.js';
import ListaVersiones from './componentes/ListaVersiones.jsx';
import ComparacionConflicto from './componentes/ComparacionConflicto.jsx';
import ComparacionStock from './componentes/ComparacionStock.jsx';
import { resumenCambioPendiente } from './comparacionClinica.js';
import { resumenVentaPendiente } from './conflictoStock.js';
import { esConflictoDeStock } from './clasificarFallo.js';
import { listarRevisionesConsulta } from './repositorio/revisiones.js';
import { cargarConsultaServidor } from './repositorio/consultaServidor.js';
import { cargarStockParaConflicto } from './repositorio/stockServidor.js';

const CATEGORIAS_PANEL = ['version_clinica', 'stock', 'version_venta', 'otro'];

const TIPOS = {
  GUARDAR_CONSULTA: 'Consulta clínica', CREAR_VENTA: 'Venta', EDITAR_VENTA: 'Edición de venta',
  REGISTRAR_PAGO: 'Cobro', REEMBOLSAR_PAGO: 'Devolución de dinero',
  CAMBIAR_ESTADO_VENTA: 'Cambio de estado', ANULAR_VENTA: 'Anulación de venta',
  UPSERT_INVENTARIO: 'Producto de inventario', ELIMINAR_INVENTARIO: 'Baja de producto',
  UPSERT_PRECIO: 'Tarifa', ELIMINAR_PRECIO: 'Baja de tarifa',
  ARCHIVAR_CONSULTA: 'Archivo de consulta', SUBIR_ADJUNTO: 'Comprobante o foto'
};

const SIN_VERSIONES = { id: null, cargando: false, error: '', lista: [] };

const ESTADOS = {
  pending: { txt: 'En espera / Cola', cls: 'bg-blue-100 text-blue-800', borde: 'border-l-blue-400' },
  failed: { txt: 'Rechazada / Error', cls: 'bg-red-100 text-red-800', borde: 'border-l-red-500' },
  conflict: { txt: 'En conflicto', cls: 'bg-amber-100 text-amber-800', borde: 'border-l-amber-400' },
  descartada: { txt: 'Descartada', cls: 'bg-gray-200 text-gray-600', borde: 'border-l-gray-300' }
};

export default function PanelSincronizacion({ abierta, cerrar, gestor, soloProblemas = false }) {
  const [ops, setOps] = useState([]);
  const [cargando, setCargando] = useState(false);
  const [trabajando, setTrabajando] = useState(false);
  const [errorPanel, setErrorPanel] = useState('');
  const [resumenConflictos, setResumenConflictos] = useState(null);
  const [versiones, setVersiones] = useState(SIN_VERSIONES);
  const [comparacion, setComparacion] = useState({ id: null, cargando: false, error: '', servidor: null });
  const [stockVenta, setStockVenta] = useState({ id: null, cargando: false, error: '', resultado: null });
  const ref = useRef(null);

  const cargar = useCallback(async () => {
    if (!gestor?.obtenerDetalleCola) return;
    setCargando(true);
    try {
      const [detalle, resumen] = await Promise.all([
        gestor.obtenerDetalleCola(),
        typeof gestor.obtenerResumenConflictos === 'function'
          ? gestor.obtenerResumenConflictos().catch(() => null)
          : Promise.resolve(null)
      ]);
      setOps(detalle);
      setResumenConflictos(resumen);
      setErrorPanel('');
    } catch {
      setErrorPanel('No se pudo consultar la cola de sincronización. Inténtalo de nuevo.');
    } finally {
      setCargando(false);
    }
  }, [gestor]);

  useEffect(() => {
    if (!abierta) return;
    void Promise.resolve().then(cargar);
    ref.current?.focus();
  }, [abierta, cargar]);

  useEffect(() => {
    if (!abierta) return;
    const esc = e => { if (e.key === 'Escape') cerrar(); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [abierta, cerrar]);

  if (!abierta) return null;

  // En modo problemas mostramos todo lo que está pendiente o con fallos
  const itemsAMostrar = soloProblemas 
    ? ops.filter(o => o.estado !== 'descartada') 
    : ops;
  const problemas = ops.filter(o => o.estado !== 'pending' && o.estado !== 'descartada');

  // Si el gestor no expone el registro histórico (o aún no hay eventos), se
  // resume lo que sí está en la cola: nunca se oculta un conflicto activo.
  const conflictosEnCola = ops
    .filter(o => o.estado === 'conflict')
    .map(o => ({ motivo: o.motivo, tipoOperacion: o.tipo }));
  const resumenVisible = resumenConflictos?.total > 0
    ? resumenConflictos
    : { ...resumirConflictos(conflictosEnCola), equipo: null, activos: conflictosEnCola.length };
  const totalConflictos = resumenVisible.total || 0;

  const verVersiones = async op => {
    // Si ya esta abierta y se pulsa otra vez, se cierra. Tras un error se
    // vuelve a intentar en vez de cerrar, porque eso es lo que espera el usuario.
    if (versiones.id === op.id && !versiones.cargando && !versiones.error) {
      setVersiones(SIN_VERSIONES);
      return;
    }

    setVersiones({ id: op.id, cargando: true, error: '', lista: [] });
    try {
      const lista = await listarRevisionesConsulta(op.entidad);
      setVersiones({ id: op.id, cargando: false, error: '', lista });
    } catch (error) {
      console.warn('[panel] no se pudo leer el historial de versiones:', error?.message || error);
      setVersiones({
        id: op.id,
        cargando: false,
        error: 'No se pudo cargar el historial de versiones. Inténtalo de nuevo.',
        lista: []
      });
    }
  };

  const comparar = async op => {
    // La version del servidor se trae solo cuando el usuario lo pide: abrir el
    // panel no debe lanzar una consulta por cada conflicto.
    if (comparacion.id === op.id && (comparacion.cargando || comparacion.servidor)) return;

    setComparacion({ id: op.id, cargando: true, error: '', servidor: null });
    try {
      const servidor = await cargarConsultaServidor(op.entidad);
      setComparacion({ id: op.id, cargando: false, error: '', servidor });
    } catch (error) {
      console.warn('[panel] no se pudo leer la consulta del servidor:', error?.message || error);
      setComparacion({
        id: op.id,
        cargando: false,
        error: 'No se pudo leer la versión del servidor. Revisa la conexión e inténtalo de nuevo.',
        servidor: null
      });
    }
  };

  const verStock = async (op, venta) => {
    // Igual que en la comparacion clinica: se consulta solo a pedido, para no
    // pedir el inventario del servidor cada vez que se abre el panel.
    if (stockVenta.id === op.id && (stockVenta.cargando || stockVenta.resultado)) return;

    setStockVenta({ id: op.id, cargando: true, error: '', resultado: null });
    try {
      const resultado = await cargarStockParaConflicto({
        ventaId: op.entidad,
        inventarioIds: venta.items.map(item => item.inventarioId),
        esEdicion: op.tipo === 'EDITAR_VENTA'
      });
      setStockVenta({ id: op.id, cargando: false, error: '', resultado });
    } catch (error) {
      console.warn('[panel] no se pudo leer el stock del servidor:', error?.message || error);
      setStockVenta({
        id: op.id,
        cargando: false,
        error: 'No se pudo leer el stock del servidor. Revisa la conexión e inténtalo de nuevo.',
        resultado: null
      });
    }
  };

  const reintentar = async op => {
    setTrabajando(true);
    setErrorPanel('');
    try {
      await gestor.reintentarOperacion(op.id);
      await cargar();
    } catch {
      setErrorPanel('No se pudo reintentar el cambio. Sigue guardado en el dispositivo.');
    } finally {
      setTrabajando(false);
    }
  };

  const descartar = async op => {
    // Quitar una operacion de la cola es irreversible: ese cambio ya no se
    // enviara al servidor. En un conflicto se avisa ademas de que la version
    // del otro equipo no se toca.
    if (typeof gestor?.confirmar === 'function') {
      const tipo = TIPOS[op.tipo] || op.tipo;
      const aviso = op.estado === 'conflict'
        ? `¿Quitar «${tipo}» de la cola?\n\nNada se borra de este dispositivo, pero este cambio no llegará al servidor. El trabajo guardado por el otro equipo no se toca.`
        : `¿Quitar «${tipo}» de la cola?\n\nNada se borra de este dispositivo, pero este cambio no llegará al servidor.`;
      const ok = await gestor.confirmar(aviso, 'Sí, quitar');
      if (!ok) return;
    }

    setTrabajando(true);
    setErrorPanel('');
    try {
      await gestor.descartarOperacion(op.id);
      await cargar();
    } catch {
      setErrorPanel('No se pudo quitar el cambio de la cola. No se borraron sus datos.');
    } finally {
      setTrabajando(false);
    }
  };

  const descartarTodo = async () => {
    const totalDescartar = itemsAMostrar.length;
    const ok = typeof gestor?.confirmar === 'function'
      ? await gestor.confirmar(
        `Se quitarán ${totalDescartar} operaciones de la cola.\n\nNO se borra ningún paciente, venta ni producto: esos cambios simplemente no se enviarán al servidor.`,
        'Descartar todo'
      )
      : false;
    if (!ok) return;

    setTrabajando(true);
    setErrorPanel('');
    try {
      if (typeof gestor?.descartarTodoLoAtascado === 'function') {
        await gestor.descartarTodoLoAtascado();
      } else {
        for (const op of itemsAMostrar) {
          await gestor.descartarOperacion(op.id);
        }
      }
      await cargar();
    } catch {
      setErrorPanel('No se pudieron quitar los cambios de la cola. No se borraron sus datos.');
    } finally {
      setTrabajando(false);
    }
  };

  const sincronizar = async () => {
    if (typeof gestor?.sincronizarAhora !== 'function') return;
    setTrabajando(true);
    setErrorPanel('');
    try {
      await gestor.sincronizarAhora();
      await cargar();
    } catch {
      setErrorPanel('No se pudo sincronizar ahora. Los cambios siguen guardados localmente.');
    } finally {
      setTrabajando(false);
    }
  };

  const estadoSync = gestor?.syncEstado || {};
  const ultimaSync = estadoSync.lastSync && Number.isFinite(Date.parse(estadoSync.lastSync))
    ? new Date(estadoSync.lastSync).toLocaleString('es-EC')
    : null;

  // Tiempo real: aviso discreto solo si lleva caido de verdad. El sondeo de
  // 30 s sigue trayendo los cambios, asi que no es una alarma.
  const avisoTiempoReal = resumenTiempoReal({
    estado: gestor?.tiempoReal?.estado,
    caidoMs: gestor?.tiempoReal?.caidoMs,
    online: estadoSync.online !== false
  });

  return (
    <div 
      className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-[150] p-4"
      onClick={e => e.target === e.currentTarget && cerrar()}
    >
      <div 
        role="dialog" 
        aria-modal="true" 
        aria-labelledby="titulo-sync" 
        ref={ref} 
        tabIndex={-1}
        className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden"
      >
        <div className="flex items-start justify-between gap-4 p-5 border-b bg-gray-50">
          <div>
            <h2 id="titulo-sync" className="text-lg font-black text-gray-800 flex items-center gap-2">
              {soloProblemas ? '⚠️ Resolver problemas de sincronización' : 'Estado de sincronización'}
            </h2>
            <p className="text-xs text-gray-600 mt-1" aria-live="polite">
              {estadoSync.online === false
                ? (gestor?.modoSinConexion
                  ? 'Sin sesión: los cambios están seguros en este equipo y subirán al iniciar sesión.'
                  : 'Sin conexión: los cambios están seguros en este equipo.')
                : 'Con conexión a internet.'}
              {estadoSync.phase === 'syncing' ? ' Sincronizando ahora…' : ''}
              {ultimaSync ? ` Última sincronización: ${ultimaSync}.` : ''}
            </p>
            {estadoSync.almacenamiento && (
              <p
                className={`text-xs mt-1 font-bold ${estadoSync.almacenamiento.porcentaje >= 80 ? 'text-amber-800' : 'text-gray-500'}`}
              >
                Almacenamiento del equipo: {estadoSync.almacenamiento.porcentaje} % usado
                {estadoSync.almacenamiento.porcentaje >= 80
                  ? ' — libera espacio en Respaldo y espacio.'
                  : '.'}
              </p>
            )}
            {avisoTiempoReal.nivel !== 'oculto' && (
              <p
                role="status"
                aria-live="polite"
                className={`text-xs mt-1 font-semibold ${
                  avisoTiempoReal.nivel === 'aviso'
                    ? 'text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2 py-1'
                    : avisoTiempoReal.nivel === 'ok'
                      ? 'text-green-700'
                      : 'text-gray-500'
                }`}
              >
                {avisoTiempoReal.mensaje}
              </p>
            )}
            <p className="text-xs text-gray-500 mt-0.5">
              {itemsAMostrar.length === 0 
                ? 'No hay operaciones pendientes ni bloqueadas.'
                : `${itemsAMostrar.length} elemento(s) en lista - ${problemas.length} con advertencia o error`}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button 
              type="button" 
              onClick={sincronizar}
              disabled={trabajando || estadoSync.online === false || estadoSync.phase === 'syncing'}
              className="text-xs font-bold px-3 py-2 rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 transition-colors"
            >
              {estadoSync.phase === 'syncing' ? 'Sincronizando…' : 'Reintentar todo'}
            </button>
            <button 
              type="button" 
              onClick={cerrar} 
              aria-label="Cerrar"
              className="text-gray-500 hover:text-gray-800 text-2xl leading-none px-2 py-1 rounded hover:bg-gray-100 transition-colors"
            >
              &times;
            </button>
          </div>
        </div>

        <div className="p-5 overflow-y-auto flex-1">
          {errorPanel && (
            <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg p-3 mb-3">
              {errorPanel}
            </p>
          )}
          {cargando && <p className="text-sm text-gray-500 text-center py-4">Consultando cola…</p>}

          {!cargando && totalConflictos > 0 && (
            <section
              aria-labelledby="titulo-conflictos"
              className="mb-4 rounded-xl border border-amber-200 bg-amber-50/60 p-3.5"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 id="titulo-conflictos" className="text-sm font-black text-amber-900">
                  Resumen de conflictos
                </h3>
                <span className="text-[11px] font-bold text-amber-800">
                  {resumenVisible.activos > 0
                    ? `${resumenVisible.activos} activo(s) en la cola`
                    : 'Ninguno activo ahora'}
                  {' · '}{totalConflictos} registrado(s)
                </span>
              </div>

              <dl className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-2.5">
                {CATEGORIAS_PANEL.map(clave => {
                  const categoria = CATEGORIAS_CONFLICTO[clave];
                  const cantidad = resumenVisible.porCategoria?.[clave] || 0;
                  return (
                    <div key={clave} data-testid={`conflicto-${clave}`} className="rounded-lg bg-white/80 border border-amber-100 px-2.5 py-2">
                      <dt className="text-[10px] font-bold text-gray-600 uppercase tracking-wide">
                        <span aria-hidden="true">{categoria.icono} </span>{categoria.etiqueta}
                      </dt>
                      <dd className={`text-lg font-black ${cantidad > 0 ? 'text-amber-900' : 'text-gray-400'}`}>
                        {cantidad}
                      </dd>
                    </div>
                  );
                })}
              </dl>

              <p className="text-[10px] text-gray-500 mt-1.5">
                Conteo de los conflictos registrados; los que siguen activos están incluidos.
              </p>

              {resumenVisible.equipo && (
                <p className="text-[11px] text-gray-700 mt-2 break-words">
                  <span className="font-bold">Equipo: </span>{resumenVisible.equipo.etiqueta}
                  <span className="font-mono text-gray-500" title={resumenVisible.equipo.id}>
                    {' '}#{String(resumenVisible.equipo.id || '').slice(0, 8)}
                  </span>
                  {resumenVisible.equipo.usuario ? ` · ${resumenVisible.equipo.usuario}` : ''}
                </p>
              )}

              {resumenVisible.porEquipo?.length > 1 && (
                <ul className="text-[11px] text-gray-700 mt-1 space-y-0.5">
                  {resumenVisible.porEquipo.map(equipo => (
                    <li key={equipo.equipoId}>
                      {equipo.equipo}: <strong>{equipo.total}</strong>
                      {equipo.usuario ? ` (${equipo.usuario})` : ''}
                    </li>
                  ))}
                </ul>
              )}

              {resumenVisible.ultimo && Number.isFinite(Date.parse(resumenVisible.ultimo)) && (
                <p className="text-[10px] text-gray-500 mt-1.5">
                  Último conflicto: {new Date(resumenVisible.ultimo).toLocaleString('es-EC')}
                  {' · '}se conservan 90 días en este equipo
                </p>
              )}
            </section>
          )}
          
          {!cargando && itemsAMostrar.length === 0 && (
            <div className="text-center py-10">
              <span className="text-4xl block mb-2">✅</span>
              <p className="text-sm font-bold text-gray-700">Todo está al día.</p>
              <p className="text-xs text-gray-500 mt-1">No hay operaciones pendientes ni rechazadas.</p>
            </div>
          )}

          {!cargando && itemsAMostrar.length > 0 && (
            <ul className="space-y-3">
              {itemsAMostrar.map(op => {
                const e = ESTADOS[op.estado] || ESTADOS.pending;
                const pendiente = op.tipo === 'GUARDAR_CONSULTA' ? resumenCambioPendiente(op.payload) : null;
                const ventaPendiente = op.estado === 'conflict'
                  && (op.tipo === 'CREAR_VENTA' || op.tipo === 'EDITAR_VENTA')
                  && esConflictoDeStock(op.motivo)
                  ? resumenVentaPendiente(op.payload)
                  : null;
                return (
                  <li key={op.id} className={`border-l-4 ${e.borde} bg-gray-50 rounded-r-lg p-3.5 border border-gray-100 shadow-xs`}>
                    <div className="flex items-start justify-between gap-3 flex-wrap">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-sm text-gray-800">{TIPOS[op.tipo] || op.tipo}</span>
                          <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded ${e.cls}`}>{e.txt}</span>
                          {op.intentos > 0 && (
                            <span className="text-[10px] text-gray-500 font-semibold">
                              {op.intentos} {op.intentos === 1 ? 'intento' : 'intentos'}
                            </span>
                          )}
                        </div>
                        {op.motivo && (
                          <p className="text-xs text-red-700 bg-red-50/60 p-1.5 rounded mt-1.5 border border-red-100 break-words font-medium">
                            <span className="font-bold">Causa: </span>{op.motivo}
                          </p>
                        )}
                        <p className="text-[10px] text-gray-500 mt-1">
                          Registrado: {new Date(op.creada).toLocaleString('es-EC')}
                        </p>
                      </div>

                      {/* Las opciones individuales claras para cada registro */}
                      <div className="flex gap-2 shrink-0 items-center">
                        {op.tipo === 'GUARDAR_CONSULTA' && op.entidad && (
                          <button
                            type="button"
                            disabled={trabajando}
                            onClick={() => verVersiones(op)}
                            className="text-xs font-bold px-3 py-1.5 rounded-lg bg-amber-100 text-amber-900 hover:bg-amber-200 disabled:opacity-50 transition-colors"
                            title="Ver versiones anteriores guardadas en el servidor"
                          >
                            🕘 Versiones
                          </button>
                        )}
                        <button 
                          type="button" 
                          disabled={trabajando} 
                          onClick={() => reintentar(op)}
                          className="text-xs font-bold px-3 py-1.5 rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 transition-colors shadow-xs"
                          title="Volver a intentar subir al servidor"
                        >
                          🔄 Reintentar
                        </button>
                        <button 
                          type="button" 
                          disabled={trabajando} 
                          onClick={() => descartar(op)}
                          className="text-xs font-bold px-3 py-1.5 rounded-lg bg-gray-200 text-gray-700 hover:bg-red-50 hover:text-red-700 disabled:opacity-50 transition-colors"
                          title="Quitar de la cola de subida"
                        >
                          🗑️ Descartar
                        </button>
                      </div>
                    </div>

                    {versiones.id === op.id && (
                      <section
                        className="mt-3 border-t border-gray-200 pt-3"
                        aria-label="Versiones anteriores de la consulta"
                      >
                        <h4 className="text-xs font-black text-gray-700 uppercase tracking-wide">
                          Versiones anteriores
                        </h4>
                        <p className="text-[11px] text-gray-500 mb-2">
                          Cada guardado previo queda conservado en el servidor. La versión más reciente aparece primero.
                        </p>

                        {versiones.cargando && (
                          <p className="text-xs text-gray-500">Cargando versiones…</p>
                        )}
                        {versiones.error && (
                          <p role="alert" className="text-xs text-red-700">{versiones.error}</p>
                        )}
                        {!versiones.cargando && !versiones.error && versiones.lista.length === 0 && (
                          <p className="text-xs text-gray-500">Todavía no hay versiones anteriores de esta ficha.</p>
                        )}

                        <ListaVersiones lista={versiones.lista} />
                      </section>
                    )}

                    {pendiente && op.estado === 'conflict' && (
                      <ComparacionConflicto
                        pendiente={pendiente}
                        servidor={comparacion.id === op.id ? comparacion.servidor : null}
                        cargando={comparacion.id === op.id && comparacion.cargando}
                        error={comparacion.id === op.id ? comparacion.error : ''}
                        onCargar={() => comparar(op)}
                      />
                    )}

                    {ventaPendiente && (
                      <ComparacionStock
                        venta={ventaPendiente}
                        resultado={stockVenta.id === op.id ? stockVenta.resultado : null}
                        cargando={stockVenta.id === op.id && stockVenta.cargando}
                        error={stockVenta.id === op.id ? stockVenta.error : ''}
                        onCargar={() => verStock(op, ventaPendiente)}
                      />
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          {/* Van dentro del area que se desplaza (y no fijos abajo) para no
              robarle alto a la lista de la cola en pantallas bajas. */}
          {!soloProblemas && <CopiaMensualFotos />}
          {!soloProblemas && <AccesoSinConexion gestor={gestor} />}
          {soloProblemas && (
            <DiagnosticoPanel
              pendientes={ops.length}
              online={estadoSync.online !== false}
            />
          )}
        </div>

        {/* Solo mostramos la sección de respaldo si NO se abrió en modo de resolver problemas */}
        {!soloProblemas && <RespaldoDatos />}

        {itemsAMostrar.length > 0 && (
          <div className="p-4 border-t bg-gray-50 flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
            <p className="text-xs text-gray-600 leading-tight">
              <strong className="font-bold">Descartar</strong> retira los elementos de la cola. Tus pacientes y ventas locales no se borran.
            </p>
            <button 
              type="button" 
              disabled={trabajando} 
              onClick={descartarTodo}
              className="text-xs font-bold px-4 py-2 rounded-lg bg-red-600 text-white hover:bg-red-700 disabled:opacity-50 transition-colors shrink-0"
            >
              Descartar todo ({itemsAMostrar.length})
            </button>
          </div>
        )}
      </div>
    </div>
  );
}