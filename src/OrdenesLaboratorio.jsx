import { useState, useEffect, useMemo } from 'react';
import { localDb, createUuid, nowIso } from './localDb';
import { cambiarEstadoVentaLocal } from './localRepository';
import { sincronizarAhora } from './syncEngine';
import { safeString } from './utilidades';
import { neutralizarFormula } from './escape';
import { hoyISO } from './fichaClinica';
import { mostrarAviso } from './avisos';
import { IconoEditar, IconoImprimir, IconoDescargar, IconoMas } from './componentes/Iconos.jsx';
import {
  listarProveedoresLaboratorio,
  guardarProveedorLaboratorioRemoto,
} from './servicios/sincronizacionBloque1';

const KEY_PROVEEDORES = 'laboratorios_proveedores';
const KEY_ASIGNACIONES_LAB = 'ordenes_lab_asignaciones';
const KEY_DETALLES_LAB = 'ordenes_lab_detalles_tecnicos';

const PROVEEDORES_BASE = [
  { id: 'lab-interno', nombre: 'Laboratorio Interno', telefono: '', correo: '', direccion: 'Sucursal principal', notas: 'Montaje y biselado interno' },
];

const TIPOS_EXAMEN_ORDEN = [
  { id: 'lejana', label: 'Visión lejana', desc: 'Monofocal de lejos / uso general' },
  { id: 'cercana', label: 'Visión cercana', desc: 'Lectura / visión próxima' },
  { id: 'progresivo', label: 'Progresivo / Bifocal', desc: 'Multifocal con adición' },
];

export default function OrdenesLaboratorio({
  pedidos = [],
  historial = [],
  abrirPedido,
  imprimirOrdenTrabajo,
  refrescarDatos,
  crearVentaDirecta,
  onCrearOrdenRepuesto,
}) {
  const hoy = hoyISO();
  const [subTab, setSubTab] = useState('ordenes');
  const [busqueda, setBusqueda] = useState('');
  const [filtroEstado, setFiltroEstado] = useState('activas');
  const [filtroLab, setFiltroLab] = useState('todos');

  const [proveedores, setProveedores] = useState(PROVEEDORES_BASE);
  const [asignaciones, setAsignaciones] = useState({});
  const [detallesTecnicos, setDetallesTecnicos] = useState({});
  const [modalProveedor, setModalProveedor] = useState(false);

  const [provNombre, setProvNombre] = useState('');
  const [provTel, setProvTel] = useState('');
  const [provCorreo, setProvCorreo] = useState('');
  const [provDir, setProvDir] = useState('');
  const [provNotas, setProvNotas] = useState('');

  const [codigoRecibir, setCodigoRecibir] = useState('');
  const [colaRecepcion, setColaRecepcion] = useState([]);
  const [procesandoRecepcion, setProcesandoRecepcion] = useState(false);

  // Modal Asistente Nueva Orden de Laboratorio (2 pasos + Revision previa)
  const [modalNuevaOrden, setModalNuevaOrden] = useState(false);
  const [pasoNuevaOrden, setPasoNuevaOrden] = useState(1); // 1 | 2
  const [busquedaVentaOrden, setBusquedaVentaOrden] = useState('');
  const [ventaSeleccionadaOrden, setVentaSeleccionadaOrden] = useState(null);
  const [tiposExamenMarcados, setTiposExamenMarcados] = useState(['lejana']);

  // Campos tecnicos Paso 2
  const [ordLabDestino, setOrdLabDestino] = useState('Laboratorio Interno');
  const [ordArmazonModo, setOrdArmazonModo] = useState('venta'); // 'venta' | 'cliente'
  const [ordArmazonTicket, setOrdArmazonTicket] = useState('');
  const [ordMicasTicket, setOrdMicasTicket] = useState('');
  const [ordTratamientosExtra, setOrdTratamientosExtra] = useState('');
  const [ordNumeroGuia, setOrdNumeroGuia] = useState('');
  const [ordAltura, setOrdAltura] = useState('');
  const [ordDistVertice, setOrdDistVertice] = useState('');
  const [ordAngPanoramico, setOrdAngPanoramico] = useState('');
  const [ordAngPantoscopico, setOrdAngPantoscopico] = useState('');
  const [ordMedHorizontal, setOrdMedHorizontal] = useState('');
  const [ordMedDiagonal, setOrdMedDiagonal] = useState('');
  const [ordMedVertical, setOrdMedVertical] = useState('');
  const [ordMedPuente, setOrdMedPuente] = useState('');
  const [ordTinteColor, setOrdTinteColor] = useState('');
  const [ordTinteEfecto, setOrdTinteEfecto] = useState('');
  const [ordTinteTono, setOrdTinteTono] = useState('');
  const [ordObservaciones, setOrdObservaciones] = useState('');
  const [ordFechaEntrega, setOrdFechaEntrega] = useState(hoy);

  // Modal Revision previa y Detalle de Orden con Progreso 4 pasos
  const [modalRevisionPrevia, setModalRevisionPrevia] = useState(false);
  const [ordenDetalleId, setOrdenDetalleId] = useState(null);

  useEffect(() => {
    let activo = true;
    Promise.all([
      localDb.meta.get(KEY_PROVEEDORES),
      localDb.meta.get(KEY_ASIGNACIONES_LAB),
      localDb.meta.get(KEY_DETALLES_LAB),
      listarProveedoresLaboratorio().catch(() => []),
    ])
      .then(async ([pRow, aRow, dRow, remotos]) => {
        if (!activo) return;
        const locales = Array.isArray(pRow?.value) && pRow.value.length > 0 ? pRow.value : PROVEEDORES_BASE;
        const listaRemota = Array.isArray(remotos)
          ? remotos.map((r) => ({
              id: r.id,
              nombre: r.nombre,
              telefono: safeString(r.telefono),
              correo: safeString(r.correo),
              direccion: safeString(r.contacto),
              notas: safeString(r.notas),
            }))
          : [];

        if (listaRemota.length > 0) {
          const tieneInterno = listaRemota.some((x) => x.nombre.toLowerCase() === 'laboratorio interno');
          const combinada = tieneInterno ? listaRemota : [PROVEEDORES_BASE[0], ...listaRemota];
          setProveedores(combinada);
          await localDb.meta.put({ key: KEY_PROVEEDORES, value: combinada, updatedAt: nowIso() });
        } else {
          setProveedores(locales);
        }

        if (aRow?.value && typeof aRow.value === 'object') {
          setAsignaciones(aRow.value);
        }
        if (dRow?.value && typeof dRow.value === 'object') {
          setDetallesTecnicos(dRow.value);
        }
      })
      .catch(() => {});
    return () => {
      activo = false;
    };
  }, []);

  const ordenesBase = useMemo(() => {
    const lista = Array.isArray(pedidos) ? pedidos : [];
    const vistos = new Set();
    const resultado = [];
    for (const p of lista) {
      if (!p) continue;
      const id = safeString(p.pedido_id || p.id).trim();
      if (!id || vistos.has(id)) continue;
      vistos.add(id);
      const est = safeString(p.estado).trim();
      if (est.toLowerCase() === 'anulado' || est === '' || est === 'Ninguno') continue;
      resultado.push({
        ...p,
        _ordenId: id,
        _laboratorio: asignaciones[id] || 'Laboratorio Interno',
        _tecnico: detallesTecnicos[id] || null,
      });
    }
    return resultado;
  }, [pedidos, asignaciones, detallesTecnicos]);

  const ordenDetalleActiva = useMemo(
    () => ordenesBase.find((o) => o._ordenId === ordenDetalleId) || null,
    [ordenesBase, ordenDetalleId]
  );

  // Coincidencias de ventas/pacientes para Paso 1 de Nueva Orden
  const ventasCandidatasOrden = useMemo(() => {
    const q = safeString(busquedaVentaOrden).trim().toLowerCase();
    const base = ordenesBase.filter((o) => safeString(o.estado) !== 'Entregado');
    if (!q) return base.slice(0, 8);
    return base
      .filter((o) => {
        const texto = `${safeString(o.nombre)} ${safeString(o.cedula)} ${o._ordenId} ${safeString(o.codigo_armazon)}`.toLowerCase();
        return texto.includes(q);
      })
      .slice(0, 10);
  }, [ordenesBase, busquedaVentaOrden]);

  // Busca el examen clinico mas reciente del paciente seleccionado en Paso 1
  const examenVinculadoVenta = useMemo(() => {
    if (!ventaSeleccionadaOrden) return null;
    const ced = safeString(ventaSeleccionadaOrden.cedula).trim();
    const nom = safeString(ventaSeleccionadaOrden.nombre).trim().toLowerCase();
    const encontrados = (historial || []).filter((h) => {
      if (!h) return false;
      if (ced && safeString(h.cedula).trim() === ced) return true;
      return nom && safeString(h.nombre).trim().toLowerCase() === nom;
    });
    const conRx = encontrados.find(
      (h) => safeString(h.esfera_od) !== '' || safeString(h.esfera_oi) !== ''
    );
    return conRx || encontrados[0] || ventaSeleccionadaOrden;
  }, [ventaSeleccionadaOrden, historial]);

  const abrirAsistenteNuevaOrden = () => {
    setPasoNuevaOrden(1);
    setBusquedaVentaOrden('');
    setVentaSeleccionadaOrden(null);
    setTiposExamenMarcados(['lejana']);
    setOrdLabDestino(proveedores[0]?.nombre || 'Laboratorio Interno');
    setOrdArmazonModo('venta');
    setOrdArmazonTicket('');
    setOrdMicasTicket('');
    setOrdTratamientosExtra('');
    setOrdNumeroGuia('');
    setOrdAltura('');
    setOrdDistVertice('');
    setOrdAngPanoramico('');
    setOrdAngPantoscopico('');
    setOrdMedHorizontal('');
    setOrdMedDiagonal('');
    setOrdMedVertical('');
    setOrdMedPuente('');
    setOrdTinteColor('');
    setOrdTinteEfecto('');
    setOrdTinteTono('');
    setOrdObservaciones('');
    setOrdFechaEntrega(hoy);
    setModalNuevaOrden(true);
  };

  const avanzarAPaso2Orden = () => {
    if (!ventaSeleccionadaOrden) {
      return mostrarAviso('Selecciona una venta o paciente para continuar.', 'warning');
    }
    if (tiposExamenMarcados.length === 0) {
      return mostrarAviso('Selecciona al menos un tipo de examen para la orden.', 'warning');
    }
    setOrdArmazonTicket(safeString(ventaSeleccionadaOrden.codigo_armazon));
    const descLente = [
      safeString(ventaSeleccionadaOrden.tipo_lente),
      safeString(ventaSeleccionadaOrden.material_lente),
    ]
      .filter(Boolean)
      .join(' ');
    setOrdMicasTicket(descLente);
    setOrdAltura(safeString(ventaSeleccionadaOrden.altura_od || examenVinculadoVenta?.altura_od));
    setOrdFechaEntrega(safeString(ventaSeleccionadaOrden.fecha_entrega).slice(0, 10) || hoy);
    setPasoNuevaOrden(2);
  };

  const abrirRevisionPreviaOrden = (e) => {
    e.preventDefault();
    if (!ordLabDestino) {
      return mostrarAviso('Selecciona el laboratorio destino.', 'warning');
    }
    setModalRevisionPrevia(true);
  };

  const confirmarYCrearOrdenLab = async () => {
    if (!ventaSeleccionadaOrden) return;
    if (ordFechaEntrega < hoy) {
      return mostrarAviso('La fecha de entrega estimada ya venció. Selecciona una fecha vigente.', 'warning');
    }

    const ordenId = ventaSeleccionadaOrden._ordenId;
    const folioLab = `LAB-${ordenId.slice(0, 6).toUpperCase()}`;

    const fichaTecnica = {
      folioLab,
      tiposExamen: tiposExamenMarcados,
      laboratorio: ordLabDestino,
      armazonModo: ordArmazonModo,
      armazonTicket: ordArmazonTicket || safeString(ventaSeleccionadaOrden.codigo_armazon) || 'Armazón del cliente',
      micasTicket: ordMicasTicket || `${safeString(ventaSeleccionadaOrden.tipo_lente)} ${safeString(ventaSeleccionadaOrden.material_lente)}`.trim(),
      tratamientosExtra: ordTratamientosExtra,
      numeroGuia: ordNumeroGuia,
      montaje: {
        altura: ordAltura,
        distanciaVertice: ordDistVertice,
        anguloPanoramico: ordAngPanoramico,
        anguloPantoscopico: ordAngPantoscopico,
      },
      armazonMedidas: {
        horizontal: ordMedHorizontal,
        diagonal: ordMedDiagonal,
        vertical: ordMedVertical,
        puente: ordMedPuente,
      },
      tinte: {
        color: ordTinteColor,
        efecto: ordTinteEfecto,
        tono: ordTinteTono,
      },
      observaciones: ordObservaciones,
      fechaEntrega: ordFechaEntrega,
      creadoEn: nowIso(),
      bitacora: [
        {
          id: createUuid(),
          fechaHora: nowIso(),
          evento: `Orden ${folioLab} enviada a ${ordLabDestino}`,
        },
      ],
    };

    const nuevasAsig = { ...asignaciones, [ordenId]: ordLabDestino };
    const nuevosDet = { ...detallesTecnicos, [ordenId]: fichaTecnica };

    setAsignaciones(nuevasAsig);
    setDetallesTecnicos(nuevosDet);
    await Promise.all([
      localDb.meta.put({ key: KEY_ASIGNACIONES_LAB, value: nuevasAsig, updatedAt: nowIso() }),
      localDb.meta.put({ key: KEY_DETALLES_LAB, value: nuevosDet, updatedAt: nowIso() }),
    ]);

    if (safeString(ventaSeleccionadaOrden.estado) !== 'En laboratorio') {
      await cambiarEstadoVentaLocal({ saleId: ordenId, estado: 'En laboratorio' }).catch(() => {});
      if (typeof refrescarDatos === 'function') {
        await refrescarDatos({ sync: false });
      }
      void sincronizarAhora({ pull: false });
    }

    setModalRevisionPrevia(false);
    setModalNuevaOrden(false);
    setOrdenDetalleId(ordenId);
    mostrarAviso(`Orden de laboratorio ${folioLab} creada y enviada a ${ordLabDestino}.`, 'success');
  };

  const ordenesFiltradas = useMemo(() => {
    const q = safeString(busqueda).trim().toLowerCase();
    return ordenesBase.filter((o) => {
      const est = safeString(o.estado).trim();
      if (filtroEstado === 'activas' && est === 'Entregado') return false;
      if (filtroEstado === 'laboratorio' && est !== 'En laboratorio') return false;
      if (filtroEstado === 'listas' && est !== 'Listo para Entrega') return false;
      if (filtroEstado === 'entregadas' && est !== 'Entregado') return false;

      if (filtroLab !== 'todos' && o._laboratorio !== filtroLab) return false;

      if (q) {
        const texto = `${safeString(o.nombre)} ${safeString(o.cedula)} ${safeString(o.codigo_armazon)} ${safeString(o.tipo_lente)} ${o._ordenId}`.toLowerCase();
        if (!texto.includes(q)) return false;
      }
      return true;
    });
  }, [ordenesBase, filtroEstado, filtroLab, busqueda]);

  const asignacionLab = async (ordenId, nombreLab) => {
    const nuevo = { ...asignaciones, [ordenId]: nombreLab };
    setAsignaciones(nuevo);
    await localDb.meta.put({ key: KEY_ASIGNACIONES_LAB, value: nuevo, updatedAt: nowIso() });
  };

  const guardarProveedor = async (e) => {
    e.preventDefault();
    const nombre = safeString(provNombre).trim();
    if (!nombre) return mostrarAviso('El nombre del laboratorio es obligatorio.', 'warning');

    let idFinal = createUuid();
    try {
      const res = await guardarProveedorLaboratorioRemoto({
        nombre,
        contacto: safeString(provDir).trim() || null,
        telefono: safeString(provTel).trim() || null,
        correo: safeString(provCorreo).trim() || null,
        notas: safeString(provNotas).trim() || null,
      });
      if (res?.ok && res?.proveedor?.id) {
        idFinal = res.proveedor.id;
      }
    } catch {
      // Guarda localmente si está sin conexión
    }

    const nuevoProv = {
      id: idFinal,
      nombre,
      telefono: safeString(provTel).trim(),
      correo: safeString(provCorreo).trim(),
      direccion: safeString(provDir).trim(),
      notas: safeString(provNotas).trim(),
    };
    const lista = [...proveedores, nuevoProv];
    setProveedores(lista);
    await localDb.meta.put({ key: KEY_PROVEEDORES, value: lista, updatedAt: nowIso() });
    setProvNombre('');
    setProvTel('');
    setProvCorreo('');
    setProvDir('');
    setProvNotas('');
    setModalProveedor(false);
    mostrarAviso(`Proveedor "${nombre}" guardado y sincronizado.`, 'success');
  };

  const agregarARecepcion = (e) => {
    e.preventDefault();
    const q = safeString(codigoRecibir).trim().toLowerCase();
    if (!q) return;
    const match = ordenesBase.find(
      (o) =>
        safeString(o.estado) === 'En laboratorio' &&
        (o._ordenId.toLowerCase().includes(q) ||
          safeString(o.cedula).toLowerCase() === q ||
          safeString(o.nombre).toLowerCase().includes(q) ||
          safeString(o.codigo_armazon).toLowerCase() === q)
    );
    if (!match) {
      return mostrarAviso('No se encontró ninguna orden "En laboratorio" que coincida.', 'warning');
    }
    if (colaRecepcion.some((c) => c._ordenId === match._ordenId)) {
      return mostrarAviso('Esa orden ya está en la lista de recepción.', 'warning');
    }
    setColaRecepcion((prev) => [match, ...prev]);
    setCodigoRecibir('');
  };

  const confirmarRecepcionLotes = async () => {
    if (colaRecepcion.length === 0) return;
    setProcesandoRecepcion(true);
    try {
      for (const orden of colaRecepcion) {
        await cambiarEstadoVentaLocal({ saleId: orden._ordenId, estado: 'Listo para Entrega' });
      }
      if (typeof refrescarDatos === 'function') {
        await refrescarDatos({ sync: false });
      }
      void sincronizarAhora({ pull: false });
      mostrarAviso(`${colaRecepcion.length} orden(es) marcadas como "Listo para Entrega".`, 'success');
      setColaRecepcion([]);
    } catch (err) {
      mostrarAviso('Error al recibir lentes: ' + (err?.message || 'Error'), 'error');
    } finally {
      setProcesandoRecepcion(false);
    }
  };

  const exportarOrdenesCSV = () => {
    const encabezados = ['Fecha', 'Paciente', 'Cedula', 'Estado', 'Laboratorio', 'Armazon', 'Tipo Lente', 'Material'];
    const escapar = (v) => `"${neutralizarFormula(safeString(v)).replace(/"/g, '""')}"`;
    const filas = ordenesFiltradas.map((o) =>
      [
        safeString(o.fecha_venta || o.fecha).slice(0, 10),
        o.nombre,
        o.cedula,
        o.estado,
        o._laboratorio,
        o.codigo_armazon || '',
        o.tipo_lente || '',
        o.material_lente || '',
      ]
        .map(escapar)
        .join(',')
    );
    const csv = '\uFEFF' + [encabezados.join(','), ...filas].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ordenes-lab-${hoyISO()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    mostrarAviso(`Exportadas ${ordenesFiltradas.length} orden(es) a CSV.`, 'success');
  };

  const pendientesLabCount = useMemo(
    () => ordenesBase.filter((o) => safeString(o.estado) === 'En laboratorio').length,
    [ordenesBase]
  );

  const fechaEntregaVencida = ordFechaEntrega < hoy;

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          <div>
            <h2 className="text-xl sm:text-2xl font-black text-slate-900">Órdenes de Laboratorio</h2>
            <p className="text-xs sm:text-sm text-slate-500 font-medium mt-0.5">
              Seguimiento de trabajos enviados a taller, medidas de montaje, proveedores y recepción de lentes.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {subTab === 'proveedores' && (
              <button
                type="button"
                onClick={() => setModalProveedor(true)}
                className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs sm:text-sm font-bold inline-flex items-center gap-1.5"
              >
                <IconoMas className="w-4 h-4" />
                <span>Nuevo proveedor</span>
              </button>
            )}
            <button
              type="button"
              onClick={abrirAsistenteNuevaOrden}
              className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 shadow-sm"
            >
              <IconoMas className="w-4 h-4" />
              <span>Nueva orden de laboratorio</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={() => setSubTab('ordenes')}
            className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold border transition-all ${subTab === 'ordenes' ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'}`}
          >
            Órdenes de laboratorio ({pendientesLabCount})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('proveedores')}
            className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold border transition-all ${subTab === 'proveedores' ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'}`}
          >
            Proveedores de laboratorio ({proveedores.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('recibir')}
            className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold border transition-all ${subTab === 'recibir' ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'}`}
          >
            Recibir lentes
          </button>
        </div>
      </div>

      {/* Vista detalle de orden con progreso de 4 pasos y boton Crear orden de repuesto */}
      {ordenDetalleActiva && (
        <div className="bg-white rounded-2xl shadow-sm border-2 border-slate-900 p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap justify-between items-start gap-3 pb-3 border-b border-slate-200">
            <div>
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-teal-700">
                ORDEN DE LABORATORIO • {ordenDetalleActiva._tecnico?.folioLab || `LAB-${ordenDetalleActiva._ordenId.slice(0, 6).toUpperCase()}`}
              </span>
              <h3 className="text-lg sm:text-xl font-black text-slate-900 mt-0.5">
                {safeString(ordenDetalleActiva.nombre)} — {ordenDetalleActiva._laboratorio}
              </h3>
              <p className="text-xs text-slate-500">
                Armazón: <strong>{ordenDetalleActiva._tecnico?.armazonTicket || ordenDetalleActiva.codigo_armazon || 'Armazón propio'}</strong> • Micas:{' '}
                <strong>{ordenDetalleActiva._tecnico?.micasTicket || `${safeString(ordenDetalleActiva.tipo_lente)} ${safeString(ordenDetalleActiva.material_lente)}`}</strong>
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {typeof imprimirOrdenTrabajo === 'function' && (
                <button
                  type="button"
                  onClick={() => imprimirOrdenTrabajo(ordenDetalleActiva)}
                  className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <IconoImprimir className="w-4 h-4" />
                  <span>Imprimir ticket</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  if (typeof onCrearOrdenRepuesto === 'function') {
                    onCrearOrdenRepuesto(ordenDetalleActiva);
                  } else if (typeof crearVentaDirecta === 'function') {
                    crearVentaDirecta();
                  }
                }}
                className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold"
              >
                🔁 Crear orden de repuesto
              </button>
              <button
                type="button"
                onClick={() => setOrdenDetalleId(null)}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-500 hover:bg-slate-100"
              >
                ✕
              </button>
            </div>
          </div>

          {/* Barra de progreso de 4 pasos estilo Clarya */}
          {(() => {
            const est = safeString(ordenDetalleActiva.estado);
            const pasoActual =
              est === 'Entregado' ? 4 : est === 'Listo para Entrega' ? 3 : est === 'En laboratorio' ? 2 : 1;
            const pasos = [
              { num: 1, titulo: '1. Ticket y preparación', desc: 'Orden emitida' },
              { num: 2, titulo: '2. En laboratorio', desc: ordenDetalleActiva._laboratorio },
              { num: 3, titulo: '3. Recibido en sucursal', desc: 'Control de calidad' },
              { num: 4, titulo: '4. Entregado al paciente', desc: 'Cierre de orden' },
            ];
            return (
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
                {pasos.map((p) => {
                  const completado = pasoActual >= p.num;
                  return (
                    <div
                      key={p.num}
                      className={`p-3 rounded-xl border text-xs ${
                        completado
                          ? 'bg-teal-50/80 border-teal-300 text-teal-950'
                          : 'bg-slate-50 border-slate-200 text-slate-500'
                      }`}
                    >
                      <strong className="block font-black">{p.titulo}</strong>
                      <span className="text-[11px]">{p.desc}</span>
                    </div>
                  );
                })}
              </div>
            );
          })()}

          {/* Medidas tecnicas registradas si existen */}
          {ordenDetalleActiva._tecnico && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs bg-slate-50 p-3.5 rounded-xl border border-slate-200">
              <div>
                <p className="font-extrabold uppercase text-slate-400 mb-1">Montaje</p>
                <p>Altura: <strong>{ordenDetalleActiva._tecnico.montaje?.altura || '—'} mm</strong> • D. Vértice: <strong>{ordenDetalleActiva._tecnico.montaje?.distanciaVertice || '—'} mm</strong></p>
                <p>Panorámico: <strong>{ordenDetalleActiva._tecnico.montaje?.anguloPanoramico || '—'}°</strong> • Pantoscópico: <strong>{ordenDetalleActiva._tecnico.montaje?.anguloPantoscopico || '—'}°</strong></p>
              </div>
              <div>
                <p className="font-extrabold uppercase text-slate-400 mb-1">Medidas Armazón</p>
                <p>H: <strong>{ordenDetalleActiva._tecnico.armazonMedidas?.horizontal || '—'}</strong> • D: <strong>{ordenDetalleActiva._tecnico.armazonMedidas?.diagonal || '—'}</strong> • V: <strong>{ordenDetalleActiva._tecnico.armazonMedidas?.vertical || '—'}</strong> • Puente: <strong>{ordenDetalleActiva._tecnico.armazonMedidas?.puente || '—'}</strong></p>
              </div>
              <div>
                <p className="font-extrabold uppercase text-slate-400 mb-1">Tinte y Guía</p>
                <p>Tinte: <strong>{ordenDetalleActiva._tecnico.tinte?.color || 'Sin tinte'}</strong> {ordenDetalleActiva._tecnico.tinte?.efecto} {ordenDetalleActiva._tecnico.tinte?.tono}</p>
                <p>Guía: <strong>{ordenDetalleActiva._tecnico.numeroGuia || '—'}</strong></p>
              </div>
            </div>
          )}
        </div>
      )}

      {subTab === 'ordenes' && (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 sm:p-6 space-y-4">
          <div className="flex flex-col lg:flex-row gap-2.5">
            <input
              type="text"
              aria-label="Buscar orden por paciente, cédula o armazón"
              placeholder="Buscar paciente, cédula, armazón o tipo de lente…"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              className="flex-1 px-3.5 py-2 border border-slate-300 rounded-xl bg-slate-50 focus:bg-white text-sm text-slate-900 outline-none focus:ring-2 focus:ring-teal-500"
            />
            <select
              aria-label="Filtrar por estado de orden"
              value={filtroEstado}
              onChange={(e) => setFiltroEstado(e.target.value)}
              className="px-3.5 py-2 border border-slate-300 rounded-xl bg-white text-xs sm:text-sm font-bold text-slate-700"
            >
              <option value="activas">Activas (sin entregar)</option>
              <option value="laboratorio">En laboratorio</option>
              <option value="listas">Listas para entrega</option>
              <option value="entregadas">Entregadas</option>
              <option value="todas">Todas</option>
            </select>
            <select
              aria-label="Filtrar por laboratorio"
              value={filtroLab}
              onChange={(e) => setFiltroLab(e.target.value)}
              className="px-3.5 py-2 border border-slate-300 rounded-xl bg-white text-xs sm:text-sm font-bold text-slate-700"
            >
              <option value="todos">Todos los laboratorios</option>
              {proveedores.map((p) => (
                <option key={p.id} value={p.nombre}>{p.nombre}</option>
              ))}
            </select>
            <button
              type="button"
              onClick={exportarOrdenesCSV}
              disabled={ordenesFiltradas.length === 0}
              className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <IconoDescargar className="w-4 h-4" />
              <span>Exportar CSV</span>
            </button>
          </div>

          {ordenesFiltradas.length === 0 ? (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500 font-medium">
              No se encontraron órdenes de laboratorio con estos filtros.
            </div>
          ) : (
            <div className="space-y-3">
              {ordenesFiltradas.map((o) => (
                <div key={o._ordenId} className="border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3 bg-slate-50/40">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-[11px] font-bold text-slate-500">
                        {o._tecnico?.folioLab || `LAB-${o._ordenId.slice(0, 6).toUpperCase()}`}
                      </span>
                      <span className="font-black text-slate-900 text-sm">{safeString(o.nombre) || 'Cliente'}</span>
                      <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                        o.estado === 'Entregado' ? 'bg-emerald-50 text-emerald-800 border-emerald-200' :
                        o.estado === 'Listo para Entrega' ? 'bg-blue-50 text-blue-800 border-blue-200' :
                        'bg-amber-50 text-amber-800 border-amber-200'
                      }`}>{o.estado}</span>
                    </div>
                    <p className="text-xs text-slate-600 font-medium">
                      {safeString(o.fecha_venta || o.fecha).slice(0, 10)} • Cédula: {safeString(o.cedula)}
                      {o.codigo_armazon ? ` • Armazón: ${o.codigo_armazon}` : ''}
                      {o.tipo_lente ? ` • ${o.tipo_lente} ${safeString(o.material_lente)}` : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto justify-end">
                    <select
                      aria-label={`Laboratorio asignado a ${safeString(o.nombre)}`}
                      value={o._laboratorio}
                      onChange={(e) => asignacionLab(o._ordenId, e.target.value)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-700"
                    >
                      {proveedores.map((p) => (
                        <option key={p.id} value={p.nombre}>{p.nombre}</option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => setOrdenDetalleId(o._ordenId)}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold"
                    >
                      Ver progreso
                    </button>
                    {typeof imprimirOrdenTrabajo === 'function' && (
                      <button
                        type="button"
                        onClick={() => imprimirOrdenTrabajo(o)}
                        className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold inline-flex items-center gap-1"
                      >
                        <IconoImprimir className="w-3.5 h-3.5" />
                        <span>Ticket</span>
                      </button>
                    )}
                    {typeof abrirPedido === 'function' && (
                      <button
                        type="button"
                        onClick={() => abrirPedido(o)}
                        className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1"
                      >
                        <IconoEditar className="w-3.5 h-3.5" />
                        <span>Venta</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {subTab === 'proveedores' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {proveedores.map((p) => (
            <div key={p.id} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-2 shadow-2xs">
              <h3 className="font-black text-slate-900 text-base">{p.nombre}</h3>
              {p.telefono && <p className="text-xs text-slate-600">Tel: {p.telefono}</p>}
              {p.correo && <p className="text-xs text-slate-600">{p.correo}</p>}
              {p.direccion && <p className="text-xs text-slate-500">{p.direccion}</p>}
              {p.notas && <p className="text-xs text-teal-800 font-semibold pt-2 border-t border-slate-100">{p.notas}</p>}
            </div>
          ))}
        </div>
      )}

      {subTab === 'recibir' && (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 sm:p-6 space-y-4">
          <div>
            <h3 className="font-black text-slate-900 text-base">Recibir lentes del laboratorio</h3>
            <p className="text-xs text-slate-500">Busca por nombre, cédula o código de armazón y agrégalos para marcarlos todos como «Listo para Entrega».</p>
          </div>

          <form onSubmit={agregarARecepcion} className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              aria-label="Buscar orden para recibir lentes"
              value={codigoRecibir}
              onChange={(e) => setCodigoRecibir(e.target.value)}
              placeholder="Ej. Nombre del paciente, cédula o código de armazón…"
              className="flex-1 px-3.5 py-2.5 border border-slate-300 rounded-xl bg-slate-50 focus:bg-white text-sm text-slate-900"
            />
            <button type="submit" className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-bold">
              Agregar a recepción
            </button>
          </form>

          {colaRecepcion.length === 0 ? (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-6 text-center text-xs sm:text-sm text-slate-500">
              Aún no hay órdenes agregadas a la lista de recepción.
            </div>
          ) : (
            <div className="space-y-3">
              {colaRecepcion.map((item) => (
                <div key={item._ordenId} className="p-3 rounded-xl border border-slate-200 bg-slate-50 flex justify-between items-center text-xs">
                  <div>
                    <span className="font-black text-slate-900">{item.nombre}</span>
                    <span className="text-slate-600 ml-2">({item.codigo_armazon || 'Sin armazón'} • {item._laboratorio})</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setColaRecepcion((prev) => prev.filter((x) => x._ordenId !== item._ordenId))}
                    className="text-red-700 font-bold hover:underline"
                  >
                    Quitar
                  </button>
                </div>
              ))}
              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  disabled={procesandoRecepcion}
                  onClick={confirmarRecepcionLotes}
                  className="px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-black disabled:opacity-50"
                >
                  {procesandoRecepcion ? 'Actualizando…' : `✓ Marcar ${colaRecepcion.length} como Listo para Entrega`}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Modal Asistente Nueva Orden de Laboratorio (Paso 1 y Paso 2) */}
      {modalNuevaOrden && (
        <div
          className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center z-50 p-4 overflow-y-auto"
          onClick={(e) => e.target === e.currentTarget && setModalNuevaOrden(false)}
        >
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl p-6 space-y-5 my-auto max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center pb-3 border-b border-slate-200">
              <div>
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-teal-700">
                  PASO {pasoNuevaOrden} DE 2
                </span>
                <h3 className="font-black text-slate-900 text-lg">Nueva Orden de Laboratorio</h3>
              </div>
              <button
                type="button"
                onClick={() => setModalNuevaOrden(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700"
              >
                ✕
              </button>
            </div>

            {pasoNuevaOrden === 1 ? (
              <div className="space-y-4">
                <div>
                  <label htmlFor="busq-venta-orden" className="block text-xs font-bold text-slate-700 mb-1">
                    Busca por paciente, cédula o folio de venta *
                  </label>
                  <input
                    id="busq-venta-orden"
                    type="text"
                    value={busquedaVentaOrden}
                    onChange={(e) => setBusquedaVentaOrden(e.target.value)}
                    placeholder="Escribe el nombre o cédula del paciente..."
                    className="w-full p-2.5 rounded-xl border border-slate-300 bg-slate-50 text-sm text-slate-900"
                  />
                </div>

                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl max-h-48 overflow-y-auto">
                  {ventasCandidatasOrden.length === 0 ? (
                    <p className="p-4 text-xs text-slate-500 text-center">No hay ventas activas que coincidan.</p>
                  ) : (
                    ventasCandidatasOrden.map((v) => {
                      const sel = ventaSeleccionadaOrden?._ordenId === v._ordenId;
                      return (
                        <button
                          key={v._ordenId}
                          type="button"
                          onClick={() => setVentaSeleccionadaOrden(v)}
                          className={`w-full text-left p-3 text-xs flex justify-between items-center transition ${
                            sel ? 'bg-slate-900 text-white' : 'hover:bg-slate-50 text-slate-800'
                          }`}
                        >
                          <div>
                            <strong className="block">{v.nombre}</strong>
                            <span className={sel ? 'text-slate-300' : 'text-slate-500'}>
                              {safeString(v.fecha_venta || v.fecha).slice(0, 10)} • Armazón: {v.codigo_armazon || 'Sin armazón'} • {v.tipo_lente || 'Lente'}
                            </span>
                          </div>
                          <span className="font-mono text-[11px] font-bold">
                            {sel ? '✓ Seleccionada' : v.cedula}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>

                {ventaSeleccionadaOrden && (
                  <>
                    <div className="rounded-xl bg-teal-50/70 border border-teal-200 p-3.5 text-xs space-y-1">
                      <div className="flex justify-between items-center">
                        <span className="font-extrabold uppercase text-teal-900">Examen que se usa</span>
                        <span className="px-2 py-0.5 rounded-full bg-white text-teal-800 font-bold border border-teal-200">
                          Enlazado a esta venta
                        </span>
                      </div>
                      <p className="text-slate-800">
                        OD: <strong>{examenVinculadoVenta?.esfera_od || '0.00'}</strong> / <strong>{examenVinculadoVenta?.cilindro_od || '0.00'}</strong> x <strong>{examenVinculadoVenta?.eje_od || '0'}°</strong> (Add {examenVinculadoVenta?.adicion_od || '0.00'}) |
                        OI: <strong>{examenVinculadoVenta?.esfera_oi || '0.00'}</strong> / <strong>{examenVinculadoVenta?.cilindro_oi || '0.00'}</strong> x <strong>{examenVinculadoVenta?.eje_oi || '0'}°</strong> (Add {examenVinculadoVenta?.adicion_oi || '0.00'})
                      </p>
                    </div>

                    <div className="space-y-2">
                      <p className="text-xs font-extrabold uppercase text-slate-500">
                        ¿Qué tipos de examen llevan orden de laboratorio?
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        {TIPOS_EXAMEN_ORDEN.map((t) => {
                          const activo = tiposExamenMarcados.includes(t.id);
                          return (
                            <button
                              key={t.id}
                              type="button"
                              onClick={() =>
                                setTiposExamenMarcados((prev) =>
                                  prev.includes(t.id) ? prev.filter((x) => x !== t.id) : [...prev, t.id]
                                )
                              }
                              className={`p-3 rounded-xl border text-left transition ${
                                activo
                                  ? 'bg-slate-900 text-white border-slate-900'
                                  : 'bg-white text-slate-800 border-slate-200 hover:bg-slate-50'
                              }`}
                            >
                              <strong className="block text-xs">{t.label}</strong>
                              <span className={`text-[11px] ${activo ? 'text-slate-300' : 'text-slate-500'}`}>
                                {t.desc}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </>
                )}

                <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={() => setModalNuevaOrden(false)}
                    className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={avanzarAPaso2Orden}
                    className="px-5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold"
                  >
                    Continuar a medidas →
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={abrirRevisionPreviaOrden} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="ord-lab-dest" className="block text-xs font-bold text-slate-700 mb-1">
                      Laboratorio destino *
                    </label>
                    <select
                      id="ord-lab-dest"
                      value={ordLabDestino}
                      onChange={(e) => setOrdLabDestino(e.target.value)}
                      className="w-full p-2.5 rounded-xl border border-slate-300 bg-slate-50 text-sm font-bold text-slate-900"
                    >
                      {proveedores.map((p) => (
                        <option key={p.id} value={p.nombre}>{p.nombre}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="ord-guia" className="block text-xs font-bold text-slate-700 mb-1">
                      Número de guía / Folio externo
                    </label>
                    <input
                      id="ord-guia"
                      type="text"
                      value={ordNumeroGuia}
                      onChange={(e) => setOrdNumeroGuia(e.target.value)}
                      placeholder="Opcional"
                      className="w-full p-2.5 rounded-xl border border-slate-300 bg-slate-50 text-sm text-slate-900"
                    />
                  </div>
                </div>

                {/* Armazon y Micas con Nombre en el ticket */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                  <div className="space-y-2">
                    <label className="block text-xs font-bold text-slate-700">Armazón *</label>
                    <select
                      aria-label="Origen del armazón"
                      value={ordArmazonModo}
                      onChange={(e) => setOrdArmazonModo(e.target.value)}
                      className="w-full p-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold"
                    >
                      <option value="venta">Armazón de esta venta ({ventaSeleccionadaOrden?.codigo_armazon || 'Sin código'})</option>
                      <option value="cliente">Armazón del cliente (no es de esta venta)</option>
                    </select>
                    <input
                      type="text"
                      value={ordArmazonTicket}
                      onChange={(e) => setOrdArmazonTicket(e.target.value)}
                      placeholder="Nombre en el ticket (opcional)"
                      className="w-full p-2 rounded-lg border border-slate-300 bg-white text-xs"
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="block text-xs font-bold text-slate-700">Micas / Lentes y tratamientos *</label>
                    <input
                      type="text"
                      value={ordMicasTicket}
                      onChange={(e) => setOrdMicasTicket(e.target.value)}
                      placeholder="Nombre en el ticket (ej. Progresivo Policarbonato AR)"
                      className="w-full p-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold"
                    />
                    <input
                      type="text"
                      value={ordTratamientosExtra}
                      onChange={(e) => setOrdTratamientosExtra(e.target.value)}
                      placeholder="Tratamientos adicionales (opcional)"
                      className="w-full p-2 rounded-lg border border-slate-300 bg-white text-xs"
                    />
                  </div>
                </div>

                {/* Medidas de montaje (4 campos) */}
                <div>
                  <p className="text-xs font-extrabold uppercase text-slate-500 mb-2">Medidas de montaje</p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div>
                      <label htmlFor="m-altura" className="block text-[11px] font-bold text-slate-600 mb-1">Altura (mm)</label>
                      <input id="m-altura" type="text" value={ordAltura} onChange={(e) => setOrdAltura(e.target.value)} className="w-full p-2 rounded-lg border border-slate-300 text-xs text-center font-bold" />
                    </div>
                    <div>
                      <label htmlFor="m-vertice" className="block text-[11px] font-bold text-slate-600 mb-1">Dist. vértice (mm)</label>
                      <input id="m-vertice" type="text" value={ordDistVertice} onChange={(e) => setOrdDistVertice(e.target.value)} className="w-full p-2 rounded-lg border border-slate-300 text-xs text-center font-bold" />
                    </div>
                    <div>
                      <label htmlFor="m-panoramico" className="block text-[11px] font-bold text-slate-600 mb-1">Áng. panorámico (°)</label>
                      <input id="m-panoramico" type="text" value={ordAngPanoramico} onChange={(e) => setOrdAngPanoramico(e.target.value)} className="w-full p-2 rounded-lg border border-slate-300 text-xs text-center font-bold" />
                    </div>
                    <div>
                      <label htmlFor="m-pantoscopico" className="block text-[11px] font-bold text-slate-600 mb-1">Áng. pantoscópico (°)</label>
                      <input id="m-pantoscopico" type="text" value={ordAngPantoscopico} onChange={(e) => setOrdAngPantoscopico(e.target.value)} className="w-full p-2 rounded-lg border border-slate-300 text-xs text-center font-bold" />
                    </div>
                  </div>
                </div>

                {/* Medidas del armazon (4 campos) */}
                <div>
                  <p className="text-xs font-extrabold uppercase text-slate-500 mb-2">Medidas del armazón</p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div>
                      <label htmlFor="a-horiz" className="block text-[11px] font-bold text-slate-600 mb-1">Horizontal (mm)</label>
                      <input id="a-horiz" type="text" value={ordMedHorizontal} onChange={(e) => setOrdMedHorizontal(e.target.value)} className="w-full p-2 rounded-lg border border-slate-300 text-xs text-center font-bold" />
                    </div>
                    <div>
                      <label htmlFor="a-diag" className="block text-[11px] font-bold text-slate-600 mb-1">Diagonal (mm)</label>
                      <input id="a-diag" type="text" value={ordMedDiagonal} onChange={(e) => setOrdMedDiagonal(e.target.value)} className="w-full p-2 rounded-lg border border-slate-300 text-xs text-center font-bold" />
                    </div>
                    <div>
                      <label htmlFor="a-vert" className="block text-[11px] font-bold text-slate-600 mb-1">Vertical (mm)</label>
                      <input id="a-vert" type="text" value={ordMedVertical} onChange={(e) => setOrdMedVertical(e.target.value)} className="w-full p-2 rounded-lg border border-slate-300 text-xs text-center font-bold" />
                    </div>
                    <div>
                      <label htmlFor="a-puente" className="block text-[11px] font-bold text-slate-600 mb-1">Puente (mm)</label>
                      <input id="a-puente" type="text" value={ordMedPuente} onChange={(e) => setOrdMedPuente(e.target.value)} className="w-full p-2 rounded-lg border border-slate-300 text-xs text-center font-bold" />
                    </div>
                  </div>
                </div>

                {/* Tinte (Color, Efecto, Tono) */}
                <div>
                  <p className="text-xs font-extrabold uppercase text-slate-500 mb-2">Tinte (opcional)</p>
                  <div className="grid grid-cols-3 gap-2.5">
                    <select aria-label="Color de tinte" value={ordTinteColor} onChange={(e) => setOrdTinteColor(e.target.value)} className="p-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold">
                      <option value="">Sin tinte (Color)</option>
                      <option value="Amarillo">Amarillo</option>
                      <option value="Azul">Azul</option>
                      <option value="Café">Café</option>
                      <option value="Gris">Gris</option>
                      <option value="Rosa">Rosa</option>
                      <option value="Rojo">Rojo</option>
                    </select>
                    <select aria-label="Efecto de tinte" value={ordTinteEfecto} onChange={(e) => setOrdTinteEfecto(e.target.value)} className="p-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold">
                      <option value="">Efecto</option>
                      <option value="Desvanecido">Desvanecido</option>
                      <option value="Uniforme">Uniforme</option>
                    </select>
                    <select aria-label="Tono de tinte" value={ordTinteTono} onChange={(e) => setOrdTinteTono(e.target.value)} className="p-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold">
                      <option value="">Tono</option>
                      <option value="Uno">Uno</option>
                      <option value="Dos">Dos</option>
                      <option value="Tres">Tres</option>
                      <option value="Igualar color">Igualar color</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="ord-obs" className="block text-xs font-bold text-slate-700 mb-1">Observaciones para taller</label>
                  <input
                    id="ord-obs"
                    type="text"
                    value={ordObservaciones}
                    onChange={(e) => setOrdObservaciones(e.target.value)}
                    placeholder="Instrucciones especiales de biselado, centrado o descentrado..."
                    className="w-full p-2.5 rounded-xl border border-slate-300 bg-slate-50 text-xs text-slate-900"
                  />
                </div>

                <div className="flex justify-between gap-2 pt-2 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={() => setPasoNuevaOrden(1)}
                    className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700"
                  >
                    ← Volver
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-black"
                  >
                    Revisar y enviar →
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Modal Confirmacion "Revisa la orden antes de crearla" + Alerta fecha vencida */}
      {modalRevisionPrevia && ventaSeleccionadaOrden && (
        <div
          className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-4"
          onClick={(e) => e.target === e.currentTarget && setModalRevisionPrevia(false)}
        >
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg p-6 space-y-4">
            <h3 className="font-black text-slate-900 text-lg">Revisa la orden antes de crearla</h3>

            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2 text-xs">
              <p><strong>Paciente:</strong> {ventaSeleccionadaOrden.nombre}</p>
              <p><strong>Laboratorio destino:</strong> {ordLabDestino}</p>
              <p><strong>Armazón:</strong> {ordArmazonTicket || ventaSeleccionadaOrden.codigo_armazon || 'Armazón propio'}</p>
              <p><strong>Micas / Tratamientos:</strong> {ordMicasTicket || 'Según venta'} {ordTratamientosExtra}</p>
              <div className="pt-2 border-t border-slate-200 grid grid-cols-2 gap-2 font-mono text-[11px]">
                <div>
                  <strong>OD:</strong> {examenVinculadoVenta?.esfera_od || '0.00'} / {examenVinculadoVenta?.cilindro_od || '0.00'} x {examenVinculadoVenta?.eje_od || '0'}°
                </div>
                <div>
                  <strong>OI:</strong> {examenVinculadoVenta?.esfera_oi || '0.00'} / {examenVinculadoVenta?.cilindro_oi || '0.00'} x {examenVinculadoVenta?.eje_oi || '0'}°
                </div>
              </div>
            </div>

            {fechaEntregaVencida && (
              <div className="rounded-xl bg-amber-50 border border-amber-300 p-3.5 space-y-2 text-xs text-amber-950">
                <p className="font-bold">
                  ⚠️ La fecha estimada de entrega ({ordFechaEntrega}) ya pasó. Selecciona una nueva fecha de entrega:
                </p>
                <input
                  type="date"
                  aria-label="Nueva fecha de entrega"
                  min={hoy}
                  value={ordFechaEntrega}
                  onChange={(e) => setOrdFechaEntrega(e.target.value)}
                  className="w-full p-2 rounded-lg border border-amber-400 bg-white font-bold text-slate-900"
                />
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalRevisionPrevia(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700"
              >
                Volver a editar
              </button>
              <button
                type="button"
                onClick={confirmarYCrearOrdenLab}
                className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-black"
              >
                Confirmar y crear la orden
              </button>
            </div>
          </div>
        </div>
      )}

      {modalProveedor && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center z-50 p-4" onClick={(e) => e.target === e.currentTarget && setModalProveedor(false)}>
          <form onSubmit={guardarProveedor} className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md p-6 space-y-3">
            <h3 className="font-black text-slate-900 text-lg">Nuevo proveedor de laboratorio</h3>
            <div>
              <label htmlFor="prov-nombre" className="block text-xs font-bold text-slate-700 mb-1">Nombre</label>
              <input id="prov-nombre" type="text" value={provNombre} onChange={(e) => setProvNombre(e.target.value)} placeholder="Ej. Óptica Lab Central" className="w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 text-sm text-slate-900" required />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="prov-tel" className="block text-xs font-bold text-slate-700 mb-1">Teléfono</label>
                <input id="prov-tel" type="tel" value={provTel} onChange={(e) => setProvTel(e.target.value)} className="w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 text-sm text-slate-900" />
              </div>
              <div>
                <label htmlFor="prov-correo" className="block text-xs font-bold text-slate-700 mb-1">Correo</label>
                <input id="prov-correo" type="email" value={provCorreo} onChange={(e) => setProvCorreo(e.target.value)} className="w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 text-sm text-slate-900" />
              </div>
            </div>
            <div>
              <label htmlFor="prov-dir" className="block text-xs font-bold text-slate-700 mb-1">Dirección</label>
              <input id="prov-dir" type="text" value={provDir} onChange={(e) => setProvDir(e.target.value)} className="w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 text-sm text-slate-900" />
            </div>
            <div>
              <label htmlFor="prov-notas" className="block text-xs font-bold text-slate-700 mb-1">Notas / Tipo de servicio</label>
              <input id="prov-notas" type="text" value={provNotas} onChange={(e) => setProvNotas(e.target.value)} placeholder="Ej. Bifocales y progresivos, entrega en 3 días" className="w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 text-sm text-slate-900" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setModalProveedor(false)} className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700">Cancelar</button>
              <button type="submit" className="px-5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold">Guardar proveedor</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}