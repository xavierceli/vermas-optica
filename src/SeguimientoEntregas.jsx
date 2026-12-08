import { useState, useEffect, useMemo, useRef } from 'react';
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
  onIrA,
}) {
  const [tabEntrega, setTabEntrega] = useState('por_entregar');
  const [busqueda, setBusqueda] = useState('');
  const [filtroTipoLente, setFiltroTipoLente] = useState('todos');
  const [ordenarPor, setOrdenarPor] = useState('entrega');
  const [panelFiltrosAbierto, setPanelFiltrosAbierto] = useState(false);
  const [modalAyuda, setModalAyuda] = useState(false);
  const [seleccionadoId, setSeleccionadoId] = useState(null);

  // Modal Recibir lentes + cámara
  const [modalRecibirLentes, setModalRecibirLentes] = useState(false);
  const [folioRecibir, setFolioRecibir] = useState('');
  const [colaRecibir, setColaRecibir] = useState([]);
  const [procesandoRecibir, setProcesandoRecibir] = useState(false);
  const [camaraActiva, setCamaraActiva] = useState(false);
  const [avisoCamara, setAvisoCamara] = useState('');
  const videoRef = useRef(null);
  const streamRef = useRef(null);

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

  const detenerCamara = () => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    setCamaraActiva(false);
  };

  useEffect(() => {
    if (!modalRecibirLentes) {
      detenerCamara();
    }
    return () => detenerCamara();
  }, [modalRecibirLentes]);

  const alternarCamara = async () => {
    if (camaraActiva) {
      detenerCamara();
      return;
    }
    setAvisoCamara('');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setAvisoCamara('Este navegador no soporta cámara directa; ingresa el folio manualmente.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      streamRef.current = stream;
      setCamaraActiva(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 60);
    } catch {
      setAvisoCamara('No se pudo acceder a la cámara. Revisa los permisos o escribe el folio.');
    }
  };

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
      const textoNotas = `${safeString(p.notas)} ${safeString(p.notas_venta)} ${safeString(p.combo_nombre)}`.toLowerCase();
      const esGarantia = Boolean(p._es_garantia || textoNotas.includes('garant'));

      salida.push({
        ...p,
        _id: id,
        _fechaVenta: fechaVenta,
        _paso: calcularIndicePaso(est),
        _total: total,
        _abonado: abonado,
        _saldo: saldo,
        _montaje: detalleMontaje,
        _esGarantia: esGarantia,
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

  const regresarATraslado = async (orden) => {
    if (!orden) return;
    try {
      await cambiarEstadoVentaLocal({ saleId: orden._id, estado: 'En laboratorio' });
      if (typeof refrescarDatos === 'function') {
        await refrescarDatos({ sync: false });
      }
      void sincronizarAhora({ pull: false });
      mostrarAviso(`Orden ${orden._codigoLab} regresada a traslado / laboratorio.`, 'success');
    } catch (err) {
      mostrarAviso('No se pudo regresar a traslado: ' + (err?.message || 'Error'), 'error');
    }
  };

  const hacerVentaGarantia = (orden) => {
    if (!orden) return;
    if (typeof abrirPedido === 'function') {
      abrirPedido({
        ...orden,
        _nueva_venta: true,
        _es_garantia: true,
        venta: 0,
        abono: 0,
        estado: 'En laboratorio',
        notas: `Garantía sobre ${orden._codigoVenta} (${orden._codigoLab})`,
      });
    }
  };

  const agregarFolioRecibir = (e) => {
    e.preventDefault();
    const q = safeString(folioRecibir).trim().toLowerCase();
    if (!q) return;
    const encontrada = (pedidos || []).find((p) => {
      if (!p) return false;
      const id = safeString(p.pedido_id || p.id).trim();
      const codLab = `lab-${id.slice(0, 6).toLowerCase()}`;
      const codVta = `vta-${id.slice(0, 6).toLowerCase()}`;
      return (
        id.toLowerCase().includes(q) ||
        codLab.includes(q) ||
        codVta.includes(q) ||
        safeString(p.nombre).toLowerCase().includes(q)
      );
    });
    if (!encontrada) {
      return mostrarAviso('No se encontró ninguna orden con ese folio.', 'warning');
    }
    const id = safeString(encontrada.pedido_id || encontrada.id).trim();
    if (colaRecibir.some((x) => x._id === id)) {
      return mostrarAviso('Esa orden ya está en la lista.', 'warning');
    }
    setColaRecibir((prev) => [
      {
        ...encontrada,
        _id: id,
        _codigoLab: `LAB-${id.slice(0, 6).toUpperCase()}`,
        _codigoVenta: `VTA-${id.slice(0, 6).toUpperCase()}`,
      },
      ...prev,
    ]);
    setFolioRecibir('');
  };

  const confirmarRecepcionModal = async () => {
    if (colaRecibir.length === 0) return;
    setProcesandoRecibir(true);
    try {
      for (const item of colaRecibir) {
        await cambiarEstadoVentaLocal({ saleId: item._id, estado: 'Listo para Entrega' });
      }
      if (typeof refrescarDatos === 'function') {
        await refrescarDatos({ sync: false });
      }
      void sincronizarAhora({ pull: false });
      mostrarAviso(`${colaRecibir.length} orden(es) marcadas como listas para entrega.`, 'success');
      setColaRecibir([]);
      setModalRecibirLentes(false);
    } catch (err) {
      mostrarAviso('Error al recibir lentes: ' + (err?.message || 'Error'), 'error');
    } finally {
      setProcesandoRecibir(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Cabecera */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl sm:text-2xl font-black text-slate-900">Seguimiento de entregas</h2>
              <button
                type="button"
                onClick={() => setModalAyuda(true)}
                aria-label="Cómo entregar los lentes"
                className="w-6 h-6 rounded-full border border-slate-300 bg-white hover:bg-slate-50 text-slate-600 font-bold text-xs flex items-center justify-center"
              >
                ?
              </button>
            </div>
            <p className="text-xs sm:text-sm text-slate-500 font-medium mt-0.5">
              Lentes oftálmicos: desde que se genera su orden de laboratorio. Lentes de contacto: los que se le solicitan al almacén, hasta entregarlos al cliente.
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
              Por entrega
            </button>
            <button
              type="button"
              onClick={() => setTabEntrega('entregados')}
              className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-bold transition ${
                tabEntrega === 'entregados' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
              }`}
            >
              Entregadas (30 días)
            </button>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5 pt-2 border-t border-slate-100 items-stretch sm:items-center">
          <input
            type="text"
            aria-label="Buscar cliente, venta u orden"
            placeholder="Buscar cliente, venta u orden"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            className="flex-1 px-3.5 py-2 border border-slate-300 rounded-xl bg-slate-50 focus:bg-white text-sm text-slate-900 outline-none focus:ring-2 focus:ring-teal-500"
          />

          <div className="relative">
            <button
              type="button"
              onClick={() => setPanelFiltrosAbierto((v) => !v)}
              className="w-full sm:w-auto px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs sm:text-sm font-bold text-slate-700"
            >
              Filtros
            </button>

            {panelFiltrosAbierto && (
              <div className="fixed sm:absolute right-4 sm:right-0 mt-2 w-72 bg-white rounded-2xl shadow-2xl border border-slate-200 p-4 space-y-3 z-40 text-xs">
                <div>
                  <label htmlFor="se-filtro-tipo" className="block font-bold text-slate-500 mb-1">Tipo de lente</label>
                  <select
                    id="se-filtro-tipo"
                    value={filtroTipoLente}
                    onChange={(e) => setFiltroTipoLente(e.target.value)}
                    className="w-full p-2 rounded-lg border border-slate-300 bg-white font-bold text-slate-800"
                  >
                    <option value="todos">TODOS LOS LENTES</option>
                    <option value="oftalmicos">OFTÁLMICOS</option>
                    <option value="contacto">DE CONTACTO</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="se-ordenar" className="block font-bold text-slate-500 mb-1">Ordenar</label>
                  <select
                    id="se-ordenar"
                    value={ordenarPor}
                    onChange={(e) => setOrdenarPor(e.target.value)}
                    className="w-full p-2 rounded-lg border border-slate-300 bg-white font-bold text-slate-800"
                  >
                    <option value="entrega">Por fecha de entrega</option>
                    <option value="recientes">Más recientes</option>
                    <option value="alfabetico">Por orden del día / nombre</option>
                  </select>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              setAvisoCamara('');
              setModalRecibirLentes(true);
            }}
            className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs sm:text-sm font-bold text-slate-800 whitespace-nowrap"
          >
            Recibir lentes
          </button>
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
            <span className="inline-block px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-xs font-bold">
              Todos {ordenesActivas.length}
            </span>

            {ordenesActivas.map((item) => {
              const activo = ordenSeleccionada?._id === item._id;
              return (
                <button
                  key={item._id}
                  type="button"
                  onClick={() => setSeleccionadoId(item._id)}
                  className={`w-full text-left rounded-2xl border p-4 transition ${
                    activo
                      ? 'bg-teal-50/40 border-slate-900 shadow-2xs'
                      : 'bg-white border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex justify-between items-start gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-black text-slate-900 text-sm">{safeString(item.nombre) || 'Paciente'}</p>
                      {item._esGarantia && (
                        <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-bold">
                          Garantía
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] font-bold text-slate-600">
                      {item.estado === 'Entregado' ? `Entregada • entregada ${item._fechaVenta}` : item.estado}
                    </span>
                  </div>

                  <p className="text-[11px] font-medium text-slate-500 mt-0.5">
                    Venta {item._codigoVenta} • Examen {item._codigoLab} • vendida {item._fechaVenta}
                  </p>

                  {/* Barra de 5 segmentos */}
                  <div className="grid grid-cols-5 gap-1 mt-3">
                    {PASOS_ENTREGA.map((paso, idx) => (
                      <div key={paso} className="space-y-1">
                        <div className={`h-1.5 rounded-full ${idx <= item._paso ? 'bg-emerald-500' : 'bg-slate-200'}`} />
                      </div>
                    ))}
                  </div>

                  <div className="flex justify-between items-center mt-2 text-[11px]">
                    <span className="text-slate-500">
                      {item._montaje?.laboratorio_nombre || 'En sucursal: por preparar'} • {item._montaje?.fecha_entrega_sugerida ? `entrega ${item._montaje.fecha_entrega_sugerida}` : 'sin fecha'}
                    </span>
                    {item._esGarantia && item._saldo > 0 ? (
                      <span className="font-bold text-slate-700">Falta la venta de la garantía</span>
                    ) : item._saldo > 0 ? (
                      <span className="font-black text-amber-700 tabular-nums">Saldo: ${item._saldo.toFixed(2)}</span>
                    ) : (
                      <span className="font-bold text-emerald-700">Pagado</span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Columna Derecha: Panel Siguiente de entrega / QUÉ ESPERA */}
          {ordenSeleccionada && (
            <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-5 shadow-2xs">
              <div className="flex flex-wrap justify-between items-start gap-3 border-b border-slate-100 pb-4">
                <div>
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                    SIGUIENTE DE ENTREGA
                  </span>
                  <h3 className="text-xl font-black text-slate-900 mt-0.5">
                    {safeString(ordenSeleccionada.nombre)}
                  </h3>
                  <p className="text-xs text-slate-500 font-medium mt-0.5">
                    Entrega prometida:{' '}
                    <strong>{ordenSeleccionada._montaje?.fecha_entrega_sugerida || 'Sin fecha'}</strong>
                  </p>
                </div>

                {ordenSeleccionada.estado !== 'Entregado' && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => hacerVentaGarantia(ordenSeleccionada)}
                      className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold"
                    >
                      Hacer la venta de la garantía
                    </button>
                    <button
                      type="button"
                      onClick={() => regresarATraslado(ordenSeleccionada)}
                      className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold"
                    >
                      Regresar a traslado
                    </button>
                  </div>
                )}
              </div>

              {ordenSeleccionada._esGarantia && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3.5 text-xs space-y-1">
                  <div className="flex justify-between items-center">
                    <span className="font-black text-slate-900">Garantía {ordenSeleccionada._codigoVenta}</span>
                    <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-bold text-[10px]">
                      Sin venta aún
                    </span>
                  </div>
                  <p className="text-slate-600">
                    Desgaste por uso: Comercial o Cortésía. Desgaste por uso: Comercial o Cortésía.
                  </p>
                  <p className="text-slate-500">
                    Falta la venta de la garantía. Cuando proceda, aquí aparece su orden y se entrega desde acá.
                  </p>
                </div>
              )}

              {/* Bloque QUÉ ESPERA -> Lentes oftálmicos */}
              <div className="space-y-3">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                  QUÉ ESPERA
                </span>

                <div className="rounded-2xl border border-slate-200 p-4 space-y-4">
                  <div className="flex flex-wrap justify-between items-center gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-black text-slate-900 text-sm">
                        Lentes oftálmicos
                      </span>
                      <span className="font-mono text-xs text-slate-500">
                        {ordenSeleccionada._codigoLab}
                      </span>
                    </div>
                    <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                      ordenSeleccionada.estado === 'Entregado'
                        ? 'bg-emerald-50 text-emerald-800'
                        : 'bg-blue-50 text-blue-800'
                    }`}>
                      {ordenSeleccionada.estado}
                    </span>
                  </div>

                  {/* Tabla de Graduación */}
                  <div className="overflow-x-auto border border-slate-200 rounded-xl">
                    <table className="w-full text-left text-xs tabular-nums">
                      <thead className="bg-slate-50 text-slate-400 uppercase border-b border-slate-200">
                        <tr>
                          <th className="py-2 px-3">Ojo</th>
                          <th className="py-2 px-3">Esf</th>
                          <th className="py-2 px-3">Cil</th>
                          <th className="py-2 px-3">Eje</th>
                          <th className="py-2 px-3">ADD</th>
                          <th className="py-2 px-3">DIP</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-bold text-slate-900">
                        <tr>
                          <td className="py-2 px-3 text-slate-700">OD</td>
                          <td className="py-2 px-3">{safeString(ordenSeleccionada.od_esfera || ordenSeleccionada.esfera_od || '0.00')}</td>
                          <td className="py-2 px-3">{safeString(ordenSeleccionada.od_cilindro || ordenSeleccionada.cilindro_od || '0.00')}</td>
                          <td className="py-2 px-3">{safeString(ordenSeleccionada.od_eje || ordenSeleccionada.eje_od || '—')}</td>
                          <td className="py-2 px-3">{safeString(ordenSeleccionada.od_adicion || ordenSeleccionada.adicion_od || '—')}</td>
                          <td className="py-2 px-3">{safeString(ordenSeleccionada.dnp_od || ordenSeleccionada.dip || '—')}</td>
                        </tr>
                        <tr>
                          <td className="py-2 px-3 text-slate-700">OI</td>
                          <td className="py-2 px-3">{safeString(ordenSeleccionada.oi_esfera || ordenSeleccionada.esfera_oi || '0.00')}</td>
                          <td className="py-2 px-3">{safeString(ordenSeleccionada.oi_cilindro || ordenSeleccionada.cilindro_oi || '0.00')}</td>
                          <td className="py-2 px-3">{safeString(ordenSeleccionada.oi_eje || ordenSeleccionada.eje_oi || '—')}</td>
                          <td className="py-2 px-3">{safeString(ordenSeleccionada.oi_adicion || ordenSeleccionada.adicion_oi || '—')}</td>
                          <td className="py-2 px-3">{safeString(ordenSeleccionada.dnp_oi || ordenSeleccionada.dip || '—')}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  {/* Resumen técnico */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                    <div>
                      <span className="text-slate-400 block">Tipo</span>
                      <strong className="text-slate-900">{ordenSeleccionada._montaje?.vision_tipo || ordenSeleccionada.tipo_lente || 'Visión lejana'}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Mica</span>
                      <strong className="text-slate-900">{safeString(ordenSeleccionada.material_lente) || 'Estándar'}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Armazón</span>
                      <strong className="text-slate-900">{safeString(ordenSeleccionada.codigo_armazon) || 'Armazón del cliente'}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Laboratorio</span>
                      <strong className="text-slate-900">{ordenSeleccionada._montaje?.laboratorio_nombre || 'Laboratorio Interno'}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Entrega</span>
                      <strong className="text-slate-900">{ordenSeleccionada._montaje?.fecha_entrega_sugerida || ordenSeleccionada._fechaVenta}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Saldo</span>
                      <strong className={ordenSeleccionada._saldo > 0 ? 'text-amber-700' : 'text-emerald-700'}>
                        ${ordenSeleccionada._saldo.toFixed(2)}
                      </strong>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-100 flex flex-wrap justify-between items-center gap-2">
                    <button
                      type="button"
                      onClick={abrirModalLentes}
                      className="px-3.5 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-800"
                    >
                      Ver orden
                    </button>

                    <div className="flex gap-2">
                      {typeof imprimirOrdenTrabajo === 'function' && (
                        <button
                          type="button"
                          onClick={() => imprimirOrdenTrabajo(ordenSeleccionada)}
                          className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 inline-flex items-center gap-1"
                        >
                          <IconoImprimir className="w-3.5 h-3.5" />
                          <span>Imprimir</span>
                        </button>
                      )}
                      {typeof abrirPedido === 'function' && (
                        <button
                          type="button"
                          onClick={() => abrirPedido(ordenSeleccionada)}
                          className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-800"
                        >
                          Abrir venta
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Qué sigue */}
                <div className="text-xs text-slate-600 pt-1">
                  <strong className="text-slate-800">Qué sigue:</strong>{' '}
                  {ordenSeleccionada._esGarantia && ordenSeleccionada._saldo > 0
                    ? 'Falta la venta de la garantía. Por ahora no hay nada que hacer aquí.'
                    : ordenSeleccionada.estado === 'Entregado'
                    ? 'Trabajo entregado al cliente.'
                    : 'Revisa los folios y confirma la entrega cuando el paciente retire.'}
                </div>
              </div>

              {/* Acciones de entrega */}
              {ordenSeleccionada.estado !== 'Entregado' && (
                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                  {ordenSeleccionada._saldo > 0 ? (
                    <div className="flex flex-wrap items-center justify-between w-full gap-3 bg-amber-50 border border-amber-200 rounded-xl p-3.5">
                      <p className="text-xs text-amber-900 font-semibold">
                        Saldo pendiente: <strong>${ordenSeleccionada._saldo.toFixed(2)}</strong>. Registra el abono antes o al entregar.
                      </p>
                      <div className="flex gap-2">
                        {typeof onIrA === 'function' && (
                          <button
                            type="button"
                            onClick={() => onIrA('caja')}
                            className="px-3.5 py-2 rounded-xl border border-amber-300 bg-white hover:bg-amber-100 text-amber-900 text-xs font-bold"
                          >
                            Ir a caja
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

      {/* Modal Ayuda: Cómo entregar los lentes */}
      {modalAyuda && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center z-50 p-4" onClick={(e) => e.target === e.currentTarget && setModalAyuda(false)}>
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md p-6 space-y-4">
            <div>
              <h3 className="font-black text-slate-900 text-lg">Cómo entregar los lentes</h3>
              <p className="text-xs text-slate-500">De los lentes listos a las manos del cliente.</p>
            </div>
            <ol className="space-y-2.5 text-xs text-slate-700 list-decimal pl-4">
              <li><strong>Busca la venta</strong> por nombre, folio o teléfono.</li>
              <li><strong>Avísale al cliente:</strong> el ícono de WhatsApp manda el aviso de lentes listos; puedes mandarlo las veces que haga falta.</li>
              <li><strong>Si debe, liquida:</strong> con saldo no se entrega. «Cobrar $...» cobra y entrega en un solo paso; el abono queda registrado en Ventas.</li>
              <li><strong>Corrobora los folios:</strong> revisa que el folio de la venta contra el ticket y el de laboratorio contra la orden que viene con los lentes.</li>
              <li><strong>Entrega:</strong> «Entregar al cliente», revisa con qué está completo y confirma. En términos de contacto, «Recetas» anota su receta.</li>
            </ol>
            <div className="flex justify-end pt-2 border-t border-slate-100">
              <button type="button" onClick={() => setModalAyuda(false)} className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold">
                Entendido
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Recibir lentes */}
      {modalRecibirLentes && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center z-50 p-4" onClick={(e) => e.target === e.currentTarget && setModalRecibirLentes(false)}>
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-xl p-6 space-y-4">
            <div className="flex justify-between items-start gap-2">
              <div>
                <h3 className="font-black text-slate-900 text-lg">Recibir lentes</h3>
                <p className="text-xs text-slate-500">
                  Escanea el ticket de cada orden con la pistola o con la cámara del celular o escribe su folio y «Adir». Cuando tengas todos, recíbelos de una vez: quedan «Listos para entrega».
                </p>
              </div>
              <button type="button" onClick={() => setModalRecibirLentes(false)} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 font-bold">✕</button>
            </div>

            <form onSubmit={agregarFolioRecibir} className="flex gap-2">
              <input
                type="text"
                aria-label="Folio de la orden o de la venta"
                value={folioRecibir}
                onChange={(e) => setFolioRecibir(e.target.value)}
                placeholder="Folio de la orden (ej. LAB-000010) o de la venta"
                className="flex-1 px-3 py-2 border border-slate-300 rounded-xl bg-slate-50 text-xs text-slate-900"
              />
              <button type="submit" className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold">
                Agregar
              </button>
              <button type="button" onClick={alternarCamara} className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-800">
                {camaraActiva ? 'Cerrar cámara' : '📷 Cámara'}
              </button>
            </form>

            {avisoCamara && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900 font-semibold">
                {avisoCamara}
              </div>
            )}

            {camaraActiva && (
              <div className="rounded-xl overflow-hidden bg-slate-950 aspect-video">
                <video ref={videoRef} className="w-full h-full object-cover" playsInline muted />
              </div>
            )}

            {colaRecibir.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
                Aún no hay órdenes en la lista.
              </div>
            ) : (
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {colaRecibir.map((item) => (
                  <div key={item._id} className="flex justify-between items-center p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                    <span><strong>{item._codigoLab}</strong> — {safeString(item.nombre)}</span>
                    <button type="button" onClick={() => setColaRecibir((prev) => prev.filter((x) => x._id !== item._id))} className="text-rose-600 font-bold">
                      Quitar
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button type="button" onClick={() => setModalRecibirLentes(false)} className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700">
                Cerrar
              </button>
              {colaRecibir.length > 0 && (
                <button type="button" disabled={procesandoRecibir} onClick={confirmarRecepcionModal} className="px-4 py-2 rounded-xl bg-teal-700 text-white text-xs font-black disabled:opacity-50">
                  {procesandoRecibir ? 'Guardando…' : `Confirmar (${colaRecibir.length})`}
                </button>
              )}
            </div>
          </div>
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