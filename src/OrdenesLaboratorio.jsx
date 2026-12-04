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

const PROVEEDORES_BASE = [
  { id: 'lab-interno', nombre: 'Laboratorio Interno', telefono: '', correo: '', direccion: 'Sucursal principal', notas: 'Montaje y biselado interno' },
];

export default function OrdenesLaboratorio({
  pedidos = [],
  abrirPedido,
  imprimirOrdenTrabajo,
  refrescarDatos,
  crearVentaDirecta,
}) {
  const [subTab, setSubTab] = useState('ordenes');
  const [busqueda, setBusqueda] = useState('');
  const [filtroEstado, setFiltroEstado] = useState('activas');
  const [filtroLab, setFiltroLab] = useState('todos');

  const [proveedores, setProveedores] = useState(PROVEEDORES_BASE);
  const [asignaciones, setAsignaciones] = useState({});
  const [modalProveedor, setModalProveedor] = useState(false);

  const [provNombre, setProvNombre] = useState('');
  const [provTel, setProvTel] = useState('');
  const [provCorreo, setProvCorreo] = useState('');
  const [provDir, setProvDir] = useState('');
  const [provNotas, setProvNotas] = useState('');

  const [codigoRecibir, setCodigoRecibir] = useState('');
  const [colaRecepcion, setColaRecepcion] = useState([]);
  const [procesandoRecepcion, setProcesandoRecepcion] = useState(false);

  useEffect(() => {
    let activo = true;
    Promise.all([
      localDb.meta.get(KEY_PROVEEDORES),
      localDb.meta.get(KEY_ASIGNACIONES_LAB),
      listarProveedoresLaboratorio().catch(() => []),
    ])
      .then(async ([pRow, aRow, remotos]) => {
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
      })
      .catch(() => {});
    return () => { activo = false; };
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
      });
    }
    return resultado;
  }, [pedidos, asignaciones]);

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
    const match = ordenesBase.find((o) =>
      safeString(o.estado) === 'En laboratorio' && (
        o._ordenId.toLowerCase().includes(q) ||
        safeString(o.cedula).toLowerCase() === q ||
        safeString(o.nombre).toLowerCase().includes(q) ||
        safeString(o.codigo_armazon).toLowerCase() === q
      )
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
    const filas = ordenesFiltradas.map((o) => [
      safeString(o.fecha_venta || o.fecha).slice(0, 10),
      o.nombre,
      o.cedula,
      o.estado,
      o._laboratorio,
      o.codigo_armazon || '',
      o.tipo_lente || '',
      o.material_lente || '',
    ].map(escapar).join(','));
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

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          <div>
            <h2 className="text-xl sm:text-2xl font-black text-slate-900">Órdenes de Laboratorio</h2>
            <p className="text-xs sm:text-sm text-slate-500 font-medium mt-0.5">
              Seguimiento de trabajos enviados a taller, proveedores externos y recepción de lentes.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {subTab === 'proveedores' && (
              <button
                type="button"
                onClick={() => setModalProveedor(true)}
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5"
              >
                <IconoMas className="w-4 h-4" />
                <span>Nuevo proveedor</span>
              </button>
            )}
            {typeof crearVentaDirecta === 'function' && (
              <button
                type="button"
                onClick={crearVentaDirecta}
                className="px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5"
              >
                <IconoMas className="w-4 h-4" />
                <span>Nueva orden / venta</span>
              </button>
            )}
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
                    {typeof imprimirOrdenTrabajo === 'function' && (
                      <button
                        type="button"
                        onClick={() => imprimirOrdenTrabajo(o)}
                        className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold inline-flex items-center gap-1"
                      >
                        <IconoImprimir className="w-3.5 h-3.5" />
                        <span>Orden Lab</span>
                      </button>
                    )}
                    {typeof abrirPedido === 'function' && (
                      <button
                        type="button"
                        onClick={() => abrirPedido(o)}
                        className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1"
                      >
                        <IconoEditar className="w-3.5 h-3.5" />
                        <span>Abrir</span>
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