import { useState, useEffect, useMemo, useRef } from 'react';
import { localDb, createUuid, nowIso } from './localDb';
import { cambiarEstadoVentaLocal } from './localRepository';
import { sincronizarAhora } from './syncEngine';
import { safeString, safeNum } from './utilidades';
import { neutralizarFormula } from './escape';
import { hoyISO } from './fichaClinica';
import { calcularSaldo } from './reglas';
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
  { id: 'lab-interno', nombre: 'Laboratorio Interno Sucursal', telefono: '', correo: '', direccion: 'Sucursal principal', notas: 'Montaje y biselado interno' },
  { id: 'lab-augen', nombre: 'Augen Labs', telefono: '', correo: '', direccion: '', notas: 'Lentes oftálmicos y tratamientos' },
  { id: 'lab-essilor', nombre: 'Essilor Luxottica Lab', telefono: '', correo: '', direccion: '', notas: 'Varilux y Crizal' },
  { id: 'lab-zeiss', nombre: 'Zeiss Vision Care', telefono: '', correo: '', direccion: '', notas: 'Lentes de precisión' },
];

const TIPOS_EXAMEN_ORDEN = [
  { id: 'lejana', label: 'Visión lejana', desc: 'Monofocal de lejos / uso general' },
  { id: 'cercana', label: 'Visión cercana', desc: 'Lectura / visión próxima' },
  { id: 'progresivo', label: 'Progresivo / Bifocal', desc: 'Multifocal con adición' },
];

function fechaOffsetISO(dias) {
  const d = new Date();
  d.setDate(d.getDate() + dias);
  return d.toISOString().slice(0, 10);
}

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
  const [ordenamiento, setOrdenamiento] = useState('recientes');
  const [fechaDesde, setFechaDesde] = useState('');
  const [fechaHasta, setFechaHasta] = useState('');
  const [soloVencidas, setSoloVencidas] = useState(false);
  const [panelFiltrosAbierto, setPanelFiltrosAbierto] = useState(false);

  const [modalAyuda, setModalAyuda] = useState(false);
  const [ordenVistaRapidaId, setOrdenVistaRapidaId] = useState(null);
  const [ordenVerificarEntrega, setOrdenVerificarEntrega] = useState(null);
  const [folioVentaConfirmado, setFolioVentaConfirmado] = useState('');
  const [folioLabConfirmado, setFolioLabConfirmado] = useState('');

  // Camara en "Recibir lentes"
  const [modalCamara, setModalCamara] = useState(false);
  const [camaraBloqueada, setCamaraBloqueada] = useState(false);
  const videoRef = useRef(null);
  const streamRef = useRef(null);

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
  const [pasoNuevaOrden, setPasoNuevaOrden] = useState(1);
  const [busquedaVentaOrden, setBusquedaVentaOrden] = useState('');
  const [ventaSeleccionadaOrden, setVentaSeleccionadaOrden] = useState(null);
  const [tiposExamenMarcados, setTiposExamenMarcados] = useState(['lejana']);

  const [ordLabDestino, setOrdLabDestino] = useState('Laboratorio Interno Sucursal');
  const [ordArmazonModo, setOrdArmazonModo] = useState('venta');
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
          const tieneInterno = listaRemota.some((x) => x.nombre.toLowerCase().includes('laboratorio interno'));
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

  const detenerCamara = () => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
  };

  useEffect(() => {
    if (!modalCamara) {
      detenerCamara();
      return;
    }
    let cancelado = false;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCamaraBloqueada(true);
      return;
    }
    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
      .then((stream) => {
        if (cancelado) {
          for (const t of stream.getTracks()) t.stop();
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      })
      .catch(() => {
        if (!cancelado) {
          setModalCamara(false);
          setCamaraBloqueada(true);
        }
      });

    return () => {
      cancelado = true;
      detenerCamara();
    };
  }, [modalCamara]);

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
      if (est === '' || est === 'Ninguno') continue;
      const folioLab = detallesTecnicos[id]?.folioLab || `LAB-${id.slice(0, 6).toUpperCase()}`;
      const folioVenta = safeString(p.folio_venta) || `VTA-${id.slice(0, 6).toUpperCase()}`;
      const fechaEntregaEst = safeString(p.fecha_entrega || detallesTecnicos[id]?.fechaEntrega || fechaOffsetISO(6)).slice(0, 10);
      resultado.push({
        ...p,
        _ordenId: id,
        _folioLab: folioLab,
        _folioVenta: folioVenta,
        _fechaEntregaEst: fechaEntregaEst,
        _laboratorio: asignaciones[id] || 'Laboratorio Interno Sucursal',
        _tecnico: detallesTecnicos[id] || null,
      });
    }
    return resultado;
  }, [pedidos, asignaciones, detallesTecnicos]);

  const ordenDetalleActiva = useMemo(
    () => ordenesBase.find((o) => o._ordenId === ordenDetalleId) || null,
    [ordenesBase, ordenDetalleId]
  );

  const ordenVistaRapida = useMemo(
    () => ordenesBase.find((o) => o._ordenId === ordenVistaRapidaId) || null,
    [ordenesBase, ordenVistaRapidaId]
  );

  const ventasCandidatasOrden = useMemo(() => {
    const q = safeString(busquedaVentaOrden).trim().toLowerCase();
    const base = ordenesBase.filter((o) => safeString(o.estado) !== 'Entregado' && safeString(o.estado) !== 'Anulado');
    if (!q) return base.slice(0, 8);
    return base
      .filter((o) => {
        const texto = `${safeString(o.nombre)} ${safeString(o.cedula)} ${o._ordenId} ${safeString(o.codigo_armazon)}`.toLowerCase();
        return texto.includes(q);
      })
      .slice(0, 10);
  }, [ordenesBase, busquedaVentaOrden]);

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
    setOrdLabDestino(proveedores[0]?.nombre || 'Laboratorio Interno Sucursal');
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

  const cambiarEstadoRapidoOrden = async (orden, nuevoEstado) => {
    try {
      await cambiarEstadoVentaLocal({ saleId: orden._ordenId, estado: nuevoEstado });
      if (typeof refrescarDatos === 'function') {
        await refrescarDatos({ sync: false });
      }
      void sincronizarAhora({ pull: false });
      mostrarAviso(`Orden ${orden._folioLab} actualizada a "${nuevoEstado}".`, 'success');
    } catch (err) {
      mostrarAviso('No se pudo actualizar el estado: ' + (err?.message || 'Error'), 'error');
    }
  };

  const abrirModalEntrega = (orden) => {
    setFolioVentaConfirmado(orden._folioVenta);
    setFolioLabConfirmado(orden._folioLab);
    setOrdenVerificarEntrega(orden);
  };

  const confirmarEntregaAlCliente = async (e) => {
    e.preventDefault();
    if (!ordenVerificarEntrega) return;
    const saldo = calcularSaldo(
      safeNum(ordenVerificarEntrega.venta),
      ordenVerificarEntrega.descuento,
      safeNum(ordenVerificarEntrega.abono)
    );
    if (saldo > 0.01) {
      return mostrarAviso(`La venta tiene saldo pendiente de $${saldo.toFixed(2)}. Liquídalo antes de entregar.`, 'warning');
    }
    await cambiarEstadoRapidoOrden(ordenVerificarEntrega, 'Entregado');
    setOrdenVerificarEntrega(null);
  };

  const ordenesFiltradas = useMemo(() => {
    const q = safeString(busqueda).trim().toLowerCase();
    const filtradas = ordenesBase.filter((o) => {
      const est = safeString(o.estado).trim();
      const estLow = est.toLowerCase();
      const fCaptura = safeString(o.fecha_venta || o.fecha).slice(0, 10);
      const vencida = est !== 'Entregado' && estLow !== 'anulado' && o._fechaEntregaEst && o._fechaEntregaEst < hoy;
      const porAtrasarse = est !== 'Entregado' && estLow !== 'anulado' && o._fechaEntregaEst === hoy;

      if (filtroEstado === 'activas' && (est === 'Entregado' || estLow === 'anulado')) return false;
      if (filtroEstado === 'atrasadas' && !vencida) return false;
      if (filtroEstado === 'por_atrasarse' && !porAtrasarse) return false;
      if (filtroEstado === 'creada' && est !== 'Ninguno') return false;
      if (filtroEstado === 'enviada' && est !== 'En laboratorio') return false;
      if (filtroEstado === 'lista' && est !== 'Listo para Entrega') return false;
      if (filtroEstado === 'en_sucursal' && est !== 'Listo para Entrega') return false;
      if (filtroEstado === 'por_entregar' && est !== 'Listo para Entrega') return false;
      if (filtroEstado === 'completada' && est !== 'Entregado') return false;
      if (filtroEstado === 'cancelada' && estLow !== 'anulado') return false;

      if (soloVencidas && !vencida) return false;
      if (filtroLab !== 'todos' && o._laboratorio !== filtroLab) return false;
      if (fechaDesde && fCaptura < fechaDesde) return false;
      if (fechaHasta && fCaptura > fechaHasta) return false;

      if (q) {
        const texto = `${safeString(o.nombre)} ${safeString(o.cedula)} ${safeString(o.codigo_armazon)} ${safeString(o.tipo_lente)} ${o._ordenId} ${o._folioLab}`.toLowerCase();
        if (!texto.includes(q)) return false;
      }
      return true;
    });

    if (ordenamiento === 'fecha_entrega') {
      return [...filtradas].sort((a, b) => a._fechaEntregaEst.localeCompare(b._fechaEntregaEst));
    }
    if (ordenamiento === 'orden_dia') {
      return [...filtradas].sort((a, b) => safeString(a.fecha).localeCompare(safeString(b.fecha)));
    }
    return filtradas;
  }, [ordenesBase, filtroEstado, soloVencidas, filtroLab, fechaDesde, fechaHasta, busqueda, ordenamiento, hoy]);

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
          o._folioLab.toLowerCase().includes(q) ||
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
    const encabezados = ['Folio', 'Paciente', 'Venta', 'Examen / Laboratorio', 'Fecha captura', 'Fecha entrega', 'Estatus'];
    const escapar = (v) => `"${neutralizarFormula(safeString(v)).replace(/"/g, '""')}"`;
    const filas = ordenesFiltradas.map((o) =>
      [
        o._folioLab,
        o.nombre,
        o._folioVenta,
        `${o.tipo_lente || 'Visión lejana'} • ${o._laboratorio}`,
        safeString(o.fecha_venta || o.fecha).slice(0, 10),
        o._fechaEntregaEst,
        o.estado,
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
    mostrarAviso(`Exportadas ${ordenesFiltradas.length} orden(es) a Excel/CSV.`, 'success');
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
            <div className="flex items-center gap-2">
              <h2 className="text-xl sm:text-2xl font-black text-slate-900">Órdenes de laboratorio</h2>
              <button
                type="button"
                onClick={() => setModalAyuda(true)}
                aria-label="Ayuda sobre órdenes de laboratorio"
                className="w-6 h-6 rounded-full border border-slate-300 bg-white hover:bg-slate-50 text-slate-600 font-bold text-xs flex items-center justify-center"
              >
                ?
              </button>
            </div>
            <p className="text-xs sm:text-sm text-slate-500 font-medium mt-0.5">
              Seguimiento de las órdenes originadas en esta óptica, proveedores externos y estado de lentes.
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

      {/* Vista detalle de orden completa con progreso de 4 pasos y boton Crear orden de repuesto */}
      {ordenDetalleActiva && (
        <div className="bg-white rounded-2xl shadow-sm border-2 border-slate-900 p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap justify-between items-start gap-3 pb-3 border-b border-slate-200">
            <div>
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-teal-700">
                ORDEN DE LABORATORIO • {ordenDetalleActiva._folioLab}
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

          {(() => {
            const est = safeString(ordenDetalleActiva.estado);
            const pasoActual =
              est === 'Entregado' ? 4 : est === 'Listo para Entrega' ? 3 : est === 'En laboratorio' ? 2 : 1;
            const pasos = [
              { num: 1, titulo: '1. Imprimir su ticket y prepararla', desc: 'Orden emitida' },
              { num: 2, titulo: '2. Envié a laboratorio', desc: ordenDetalleActiva._laboratorio },
              { num: 3, titulo: '3. Recibir los lentes en la sucursal', desc: 'Control de calidad' },
              { num: 4, titulo: '4. Entregar al paciente', desc: 'Cierre de orden' },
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
              aria-label="Buscar orden por paciente, folio, consulta o venta"
              placeholder="Paciente, folio de orden, consulta o venta…"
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
              <option value="activas">Activas</option>
              <option value="atrasadas">Atrasadas</option>
              <option value="por_atrasarse">Por atrasarse</option>
              <option value="creada">Creada</option>
              <option value="enviada">Enviada</option>
              <option value="lista">Lista</option>
              <option value="en_sucursal">En sucursal</option>
              <option value="por_entregar">Por entregar</option>
              <option value="completada">Completa (entregada)</option>
              <option value="cancelada">Cancelada</option>
              <option value="todas">Todas</option>
            </select>

            <div className="relative">
              <button
                type="button"
                onClick={() => setPanelFiltrosAbierto((v) => !v)}
                className="w-full lg:w-auto px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs sm:text-sm font-bold text-slate-700 inline-flex items-center justify-center gap-1.5"
              >
                <span>Filtros</span>
              </button>

              {panelFiltrosAbierto && (
                <div className="fixed sm:absolute right-4 sm:right-0 mt-2 w-80 bg-white rounded-2xl shadow-2xl border border-slate-200 p-4 space-y-3 z-40 text-xs">
                  <div>
                    <label htmlFor="filtro-lab-pop" className="block font-bold text-slate-700 mb-1">Laboratorio</label>
                    <select
                      id="filtro-lab-pop"
                      value={filtroLab}
                      onChange={(e) => setFiltroLab(e.target.value)}
                      className="w-full p-2 rounded-lg border border-slate-300 bg-white font-semibold"
                    >
                      <option value="todos">Todos</option>
                      {proveedores.map((p) => (
                        <option key={p.id} value={p.nombre}>{p.nombre}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="orden-lab-pop" className="block font-bold text-slate-700 mb-1">Ordenar</label>
                    <select
                      id="orden-lab-pop"
                      value={ordenamiento}
                      onChange={(e) => setOrdenamiento(e.target.value)}
                      className="w-full p-2 rounded-lg border border-slate-300 bg-white font-semibold"
                    >
                      <option value="recientes">Más recientes</option>
                      <option value="orden_dia">Por orden del día</option>
                      <option value="fecha_entrega">Por fecha de entrega</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label htmlFor="f-desde-lab" className="block font-bold text-slate-700 mb-1">Desde</label>
                      <input id="f-desde-lab" type="date" value={fechaDesde} onChange={(e) => setFechaDesde(e.target.value)} className="w-full p-1.5 rounded-lg border border-slate-300" />
                    </div>
                    <div>
                      <label htmlFor="f-hasta-lab" className="block font-bold text-slate-700 mb-1">Hasta</label>
                      <input id="f-hasta-lab" type="date" value={fechaHasta} onChange={(e) => setFechaHasta(e.target.value)} className="w-full p-1.5 rounded-lg border border-slate-300" />
                    </div>
                  </div>

                  <div>
                    <span className="block font-bold text-slate-500 mb-1">Rango rápido</span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {[
                        { dias: 7, label: '7 días' },
                        { dias: 30, label: '30 días' },
                        { dias: 90, label: '90 días' },
                      ].map((r) => (
                        <button
                          key={r.dias}
                          type="button"
                          onClick={() => {
                            setFechaDesde(fechaOffsetISO(-r.dias));
                            setFechaHasta(hoy);
                          }}
                          className="py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 font-bold text-slate-700"
                        >
                          {r.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <label className="flex items-center gap-2 pt-1 cursor-pointer font-bold text-slate-700">
                    <input
                      type="checkbox"
                      checked={soloVencidas}
                      onChange={(e) => setSoloVencidas(e.target.checked)}
                    />
                    <span>Solo vencidas</span>
                  </label>

                  <div className="flex justify-between pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => {
                        setFiltroLab('todos');
                        setOrdenamiento('recientes');
                        setFechaDesde('');
                        setFechaHasta('');
                        setSoloVencidas(false);
                      }}
                      className="text-slate-500 font-bold hover:underline"
                    >
                      Limpiar
                    </button>
                    <button
                      type="button"
                      onClick={() => setPanelFiltrosAbierto(false)}
                      className="px-3 py-1 rounded-lg bg-slate-900 text-white font-bold"
                    >
                      Listo
                    </button>
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={exportarOrdenesCSV}
              disabled={ordenesFiltradas.length === 0}
              className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <IconoDescargar className="w-4 h-4" />
              <span>Exportar a Excel</span>
            </button>
          </div>

          <p className="text-xs text-slate-500 font-semibold">
            {ordenesFiltradas.length} {ordenesFiltradas.length === 1 ? 'orden encontrada' : 'órdenes encontradas'}
          </p>

          {ordenesFiltradas.length === 0 ? (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-8 text-center space-y-1">
              <p className="text-sm font-bold text-slate-700">No se encontraron órdenes de laboratorio</p>
              <p className="text-xs text-slate-500">Prueba cambiar los filtros de fecha o la búsqueda por paciente.</p>
            </div>
          ) : (
            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-400 uppercase">
                  <tr>
                    <th className="py-2.5 px-3">Orden</th>
                    <th className="py-2.5 px-3">Paciente</th>
                    <th className="py-2.5 px-3">Venta</th>
                    <th className="py-2.5 px-3">Examen / Laboratorio</th>
                    <th className="py-2.5 px-3">Fecha captura</th>
                    <th className="py-2.5 px-3">Fecha entrega</th>
                    <th className="py-2.5 px-3">Estatus</th>
                    <th className="py-2.5 px-3 text-right">Acción</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {ordenesFiltradas.map((o) => {
                    const est = safeString(o.estado).trim();
                    const vencida = est !== 'Entregado' && o._fechaEntregaEst && o._fechaEntregaEst < hoy;
                    return (
                      <tr key={o._ordenId} className="hover:bg-slate-50/70">
                        <td className="py-3 px-3 font-mono font-bold text-slate-900 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setOrdenVistaRapidaId(o._ordenId)}
                            className="hover:underline text-slate-900 font-bold"
                          >
                            {o._folioLab}
                          </button>
                        </td>
                        <td className="py-3 px-3 font-bold text-slate-900">
                          {safeString(o.nombre) || 'Cliente'}
                        </td>
                        <td className="py-3 px-3 font-mono text-slate-600 whitespace-nowrap">
                          {o._folioVenta}
                        </td>
                        <td className="py-3 px-3">
                          <span className="block font-bold text-slate-800">{safeString(o.tipo_lente) || 'Visión lejana'}</span>
                          <select
                            aria-label={`Laboratorio asignado a ${safeString(o.nombre)}`}
                            value={o._laboratorio}
                            onChange={(e) => asignacionLab(o._ordenId, e.target.value)}
                            className="mt-1 px-2 py-0.5 rounded border border-slate-200 bg-white text-[11px] text-slate-600 font-semibold"
                          >
                            {proveedores.map((p) => (
                              <option key={p.id} value={p.nombre}>{p.nombre}</option>
                            ))}
                          </select>
                        </td>
                        <td className="py-3 px-3 text-slate-600 whitespace-nowrap">
                          {safeString(o.fecha_venta || o.fecha).slice(0, 10)}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span className="font-bold text-slate-800">{o._fechaEntregaEst}</span>
                          {vencida && (
                            <span className="ml-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                              Vencida
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                            est === 'Entregado' ? 'bg-emerald-50 text-emerald-800 border-emerald-200' :
                            est === 'Listo para Entrega' ? 'bg-blue-50 text-blue-800 border-blue-200' :
                            'bg-indigo-50 text-indigo-800 border-indigo-200'
                          }`}>
                            {est === 'En laboratorio' ? 'Enviada' : est === 'Listo para Entrega' ? 'Lista' : est}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {est === 'En laboratorio' && (
                              <button
                                type="button"
                                onClick={() => cambiarEstadoRapidoOrden(o, 'Listo para Entrega')}
                                className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold"
                              >
                                Lista
                              </button>
                            )}
                            {est === 'Listo para Entrega' && (
                              <button
                                type="button"
                                onClick={() => abrirModalEntrega(o)}
                                className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold"
                              >
                                Entregar al cliente
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setOrdenDetalleId(o._ordenId)}
                              title="Ver progreso de orden"
                              className="px-2 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-bold"
                            >
                              Detalle
                            </button>
                            {typeof abrirPedido === 'function' && (
                              <button
                                type="button"
                                onClick={() => abrirPedido(o)}
                                title="Abrir venta"
                                className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700"
                              >
                                <IconoEditar className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {subTab === 'proveedores' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {proveedores.map((p) => (
            <div key={p.id} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-2 shadow-2xs">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-black text-slate-900 text-base">{p.nombre}</h3>
                {String(p.id).startsWith('lab-') && (
                  <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-500 text-[10px] font-bold">Base</span>
                )}
              </div>
              {p.telefono && <p className="text-xs text-slate-600">{p.telefono}</p>}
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
            <h3 className="font-black text-slate-900 text-base">Recibir lentes</h3>
            <p className="text-xs text-slate-500">
              Escanea el folio de cada orden con la pistola o con la cámara del celular; si la tablet te estorba o falla, escribe el folio. Cuando tengas todos, recíbelos de una vez: quedan «Listos para entrega».
            </p>
          </div>

          <form onSubmit={agregarARecepcion} className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              aria-label="Folio de la orden o de la venta"
              value={codigoRecibir}
              onChange={(e) => setCodigoRecibir(e.target.value)}
              placeholder="Folio de la orden (ej. LAB-000010) o de la venta"
              className="flex-1 px-3.5 py-2.5 border border-slate-300 rounded-xl bg-slate-50 focus:bg-white text-sm text-slate-900"
            />
            <button type="submit" className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-bold">
              Agregar
            </button>
            <button
              type="button"
              onClick={() => { setCamaraBloqueada(false); setModalCamara(true); }}
              className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs sm:text-sm font-bold"
            >
              📷 Cámara
            </button>
          </form>

          {camaraBloqueada && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 p-3.5 text-xs text-rose-900 flex flex-wrap items-center justify-between gap-2">
              <span>
                <strong>No se permite la cámara:</strong> permite el acceso a la cámara en el navegador para poder escanear o escribe el folio manualmente.
              </span>
              <button
                type="button"
                onClick={() => setCamaraBloqueada(false)}
                className="px-3 py-1 rounded-lg bg-rose-700 text-white font-bold"
              >
                Entendido
              </button>
            </div>
          )}

          {colaRecepcion.length === 0 ? (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-6 text-center text-xs sm:text-sm text-slate-500">
              Aún no hay órdenes en la lista.
            </div>
          ) : (
            <div className="space-y-3">
              {colaRecepcion.map((item) => (
                <div key={item._ordenId} className="p-3 rounded-xl border border-slate-200 bg-slate-50 flex justify-between items-center text-xs">
                  <div>
                    <span className="font-mono font-bold text-slate-500 mr-2">{item._folioLab}</span>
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
                  {procesandoRecepcion ? 'Actualizando…' : `✓ Recibir ${colaRecepcion.length} orden(es)`}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Modal Vista Rapida "Lentes de la orden" */}
      {ordenVistaRapida && (
        <div
          className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center z-50 p-4"
          onClick={(e) => e.target === e.currentTarget && setOrdenVistaRapidaId(null)}
        >
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl p-6 space-y-4">
            <div className="flex justify-between items-start gap-2 border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-black text-slate-900 text-lg">Lentes de la orden</h3>
                <p className="text-xs text-slate-500">
                  {safeString(ordenVistaRapida.nombre)} • Orden {ordenVistaRapida._folioLab} • Venta {ordenVistaRapida._folioVenta}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOrdenVistaRapidaId(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700"
              >
                ✕
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 font-bold">
                {safeString(ordenVistaRapida.tipo_lente) || 'Visión lejana'}
              </span>
              <span className="text-slate-600 font-semibold">
                Entrega sugerida: <strong>{ordenVistaRapida._fechaEntregaEst}</strong>
              </span>
            </div>

            <div className="bg-slate-50 rounded-xl border border-slate-200 p-3 overflow-x-auto">
              <p className="text-[11px] font-extrabold uppercase text-slate-400 mb-2">Graduación</p>
              <table className="w-full text-center text-xs">
                <thead className="text-slate-400 border-b border-slate-200">
                  <tr>
                    <th className="py-1">Ojo</th>
                    <th className="py-1">Esfera</th>
                    <th className="py-1">Cilindro</th>
                    <th className="py-1">Eje</th>
                    <th className="py-1">Adición</th>
                    <th className="py-1">DNP</th>
                  </tr>
                </thead>
                <tbody className="font-semibold text-slate-800">
                  <tr className="border-b border-slate-100">
                    <td className="py-1.5 font-bold">OD</td>
                    <td>{safeString(ordenVistaRapida.esfera_od) || '0.00'}</td>
                    <td>{safeString(ordenVistaRapida.cilindro_od) || '0.00'}</td>
                    <td>{safeString(ordenVistaRapida.eje_od) || '0'}°</td>
                    <td>{safeString(ordenVistaRapida.adicion_od) || '0.00'}</td>
                    <td>{safeString(ordenVistaRapida.dnp_od) || '—'}</td>
                  </tr>
                  <tr>
                    <td className="py-1.5 font-bold">OI</td>
                    <td>{safeString(ordenVistaRapida.esfera_oi) || '0.00'}</td>
                    <td>{safeString(ordenVistaRapida.cilindro_oi) || '0.00'}</td>
                    <td>{safeString(ordenVistaRapida.eje_oi) || '0'}°</td>
                    <td>{safeString(ordenVistaRapida.adicion_oi) || '0.00'}</td>
                    <td>{safeString(ordenVistaRapida.dnp_oi) || '—'}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="bg-slate-50 rounded-xl border border-slate-200 p-3 space-y-1">
                <p className="text-[11px] font-extrabold uppercase text-slate-400">Mica</p>
                <p className="font-bold text-slate-900">{safeString(ordenVistaRapida.material_lente) || 'Policarbonato'}</p>
                <p className="text-slate-600">
                  {[
                    ordenVistaRapida.tratam_ar === 'SI' ? 'AR Verde' : '',
                    ordenVistaRapida.tratam_ar_azul === 'SI' ? 'AR Azul' : '',
                    ordenVistaRapida.tratam_azul === 'SI' ? 'Filtro azul' : '',
                    ordenVistaRapida.tratam_foto === 'SI' ? 'Fotocromático' : '',
                  ].filter(Boolean).join(', ') || 'Sin tratamiento extra'}
                </p>
              </div>
              <div className="bg-slate-50 rounded-xl border border-slate-200 p-3 space-y-1">
                <p className="text-[11px] font-extrabold uppercase text-slate-400">Armazón</p>
                <p className="font-bold text-slate-900">{safeString(ordenVistaRapida.codigo_armazon) || 'Armazón propio'}</p>
                <p className="text-slate-600">
                  H: {safeString(ordenVistaRapida.param_horizontal) || '—'} • V: {safeString(ordenVistaRapida.param_vertical) || '—'} • Puente: {safeString(ordenVistaRapida.param_puente) || '—'}
                </p>
              </div>
              <div className="bg-slate-50 rounded-xl border border-slate-200 p-3 space-y-1">
                <p className="text-[11px] font-extrabold uppercase text-slate-400">Montaje</p>
                <p className="text-slate-700">Altura: <strong>{ordenVistaRapida._tecnico?.montaje?.altura || safeString(ordenVistaRapida.altura_od) || '—'}</strong></p>
                <p className="text-slate-700">D. Vértice: <strong>{ordenVistaRapida._tecnico?.montaje?.distanciaVertice || '—'}</strong></p>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => {
                  const id = ordenVistaRapida._ordenId;
                  setOrdenVistaRapidaId(null);
                  setOrdenDetalleId(id);
                }}
                className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-800"
              >
                Abrir la orden completa
              </button>
              <button
                type="button"
                onClick={() => setOrdenVistaRapidaId(null)}
                className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Verificar y Entregar al cliente */}
      {ordenVerificarEntrega && (
        <div
          className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-4"
          onClick={(e) => e.target === e.currentTarget && setOrdenVerificarEntrega(null)}
        >
          <form onSubmit={confirmarEntregaAlCliente} className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md p-6 space-y-4">
            <div>
              <h3 className="font-black text-slate-900 text-lg">Verificar y entregar</h3>
              <p className="text-xs font-bold text-slate-700 mt-0.5">{safeString(ordenVerificarEntrega.nombre)}</p>
              <p className="text-xs text-slate-500">
                Revisa que el anteojo físico y los papeles coincidan antes de cada uno para poder entregar.
              </p>
            </div>

            {(() => {
              const saldo = calcularSaldo(
                safeNum(ordenVerificarEntrega.venta),
                ordenVerificarEntrega.descuento,
                safeNum(ordenVerificarEntrega.abono)
              );
              return (
                <div className={`rounded-xl px-3.5 py-2.5 text-xs font-bold border ${saldo <= 0.01 ? 'bg-emerald-50 text-emerald-900 border-emerald-200' : 'bg-rose-50 text-rose-900 border-rose-200'}`}>
                  {saldo <= 0.01 ? '✓ Venta liquidada: no tiene saldo pendiente.' : `⚠️ Saldo pendiente: $${saldo.toFixed(2)}`}
                </div>
              );
            })()}

            <div>
              <label htmlFor="conf-folio-venta" className="block text-xs font-bold text-slate-700 mb-1">Folio de venta</label>
              <input
                id="conf-folio-venta"
                type="text"
                value={folioVentaConfirmado}
                onChange={(e) => setFolioVentaConfirmado(e.target.value)}
                className="w-full p-2.5 rounded-xl border border-slate-300 bg-slate-50 text-xs font-mono font-bold text-slate-900"
              />
              <p className="text-[11px] text-slate-500 mt-1">Coincide con el recibo o nota del cliente.</p>
            </div>

            <div>
              <label htmlFor="conf-folio-lab" className="block text-xs font-bold text-slate-700 mb-1">Folio de laboratorio</label>
              <input
                id="conf-folio-lab"
                type="text"
                value={folioLabConfirmado}
                onChange={(e) => setFolioLabConfirmado(e.target.value)}
                className="w-full p-2.5 rounded-xl border border-slate-300 bg-slate-50 text-xs font-mono font-bold text-slate-900"
              />
              <p className="text-[11px] text-slate-500 mt-1">Coincide con la orden que viene con los lentes.</p>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setOrdenVerificarEntrega(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold"
              >
                ✓ Entregar al cliente
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Escáner por cámara */}
      {modalCamara && (
        <div
          className="fixed inset-0 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center z-50 p-4"
          onClick={(e) => e.target === e.currentTarget && setModalCamara(false)}
        >
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md p-5 space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="font-black text-slate-900 text-base">Escanear tickets de laboratorio</h3>
              <button type="button" onClick={() => setModalCamara(false)} className="text-slate-400 hover:text-slate-700 font-bold">✕</button>
            </div>
            <div className="relative rounded-xl overflow-hidden bg-slate-950 aspect-video flex items-center justify-center">
              <video ref={videoRef} className="w-full h-full object-cover" playsInline muted />
              <div className="absolute inset-x-6 h-0.5 bg-rose-500 shadow-sm pointer-events-none" />
            </div>
            <p className="text-xs text-slate-500 text-center">Apunta la cámara al código o folio del ticket de laboratorio.</p>
            <div className="flex justify-end">
              <button type="button" onClick={() => setModalCamara(false)} className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold">
                Listo
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Ayuda "?" */}
      {modalAyuda && (
        <div
          className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center z-50 p-4"
          onClick={(e) => e.target === e.currentTarget && setModalAyuda(false)}
        >
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md p-6 space-y-4">
            <h3 className="font-black text-slate-900 text-lg">Cómo va una orden de laboratorio</h3>
            <p className="text-xs text-slate-500">De la venta a los lentes de regreso en la sucursal.</p>
            <ol className="space-y-2.5 text-xs text-slate-700 list-decimal pl-4">
              <li><strong>Prepara la orden:</strong> en «Nuevo examen» o «Nueva orden lab» elige la venta. Revisa graduación, armazón, mica y medidas; antes de crearla ves la vista previa.</li>
              <li><strong>Imprime su ticket:</strong> al imprimirlo, la orden queda preparada para envío y el laboratorio la ve para recogerla. Junta el ticket con el armazón.</li>
              <li><strong>Sigue en qué va:</strong> la lista dice en qué paso va cada orden: en espera de mica, en fabricación o en camino a la sucursal.</li>
              <li><strong>Recibe los lentes:</strong> en «Recibir lentes» revisa graduación y contra la orden. Si están bien, recíbelos; si no, «Rechazar lentes» con lo que está mal. Para varios, «Recibir lentes» con la pistola.</li>
              <li><strong>Para corregir o regresar una orden:</strong> ya enviada, se puede pedir en Solicitudes la aclaración Garantía (eliminaría, Dirección).</li>
            </ol>
            <div className="flex justify-end pt-2 border-t border-slate-200">
              <button type="button" onClick={() => setModalAyuda(false)} className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold">
                Entendido
              </button>
            </div>
          </div>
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
              <label htmlFor="prov-nombre" className="block text-xs font-bold text-slate-700 mb-1">Nombre *</label>
              <input id="prov-nombre" type="text" value={provNombre} onChange={(e) => setProvNombre(e.target.value)} placeholder="Ej. Óptica Lux Laboratorio" className="w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 text-sm text-slate-900" required />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="prov-tel" className="block text-xs font-bold text-slate-700 mb-1">Teléfono</label>
                <input id="prov-tel" type="tel" value={provTel} onChange={(e) => setProvTel(e.target.value)} placeholder="55 0000 0000" className="w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 text-sm text-slate-900" />
              </div>
              <div>
                <label htmlFor="prov-correo" className="block text-xs font-bold text-slate-700 mb-1">Correo</label>
                <input id="prov-correo" type="email" value={provCorreo} onChange={(e) => setProvCorreo(e.target.value)} placeholder="contacto@proveedor.com" className="w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 text-sm text-slate-900" />
              </div>
            </div>
            <div>
              <label htmlFor="prov-dir" className="block text-xs font-bold text-slate-700 mb-1">Dirección</label>
              <input id="prov-dir" type="text" value={provDir} onChange={(e) => setProvDir(e.target.value)} placeholder="Calle, número, ciudad" className="w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 text-sm text-slate-900" />
            </div>
            <div>
              <label htmlFor="prov-notas" className="block text-xs font-bold text-slate-700 mb-1">Notas / Tipo de servicio</label>
              <input id="prov-notas" type="text" value={provNotas} onChange={(e) => setProvNotas(e.target.value)} placeholder="Ej. Bifocales y progresivos, entrega en 5 días" className="w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 text-sm text-slate-900" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setModalProveedor(false)} className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700">Cancelar</button>
              <button type="submit" className="px-5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold">+ Guardar proveedor</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}