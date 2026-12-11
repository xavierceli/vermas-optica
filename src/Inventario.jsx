import { useState, useEffect, useRef, useMemo } from 'react';
import { safeString, safeNum } from './utilidades';
import { resolverUrlImagenInventario } from './imagenesInventario';
import { mostrarAviso } from './avisos';
import {
  IconoInventario,
  IconoBuscar,
  IconoImprimir,
  IconoEditar,
  IconoBorrar,
  IconoMas,
} from './componentes/Iconos.jsx';

const imprimirEtiqueta = (...args) =>
  import('./impresiones').then(modulo => modulo.imprimirEtiqueta(...args));

export default function Inventario({
  inventario = [], nuevoItemInv, editandoInvId, cargandoImagen,
  manejarCambioInv, setImagenSeleccionada, guardarItemInventario,
  cancelarEdicionInventario, cargarParaEditarInventario, eliminarItemInventario,
  esAdmin = false
}) {
  const [busqueda, setBusqueda] = useState('');
  const [filtroCategoria, setFiltroCategoria] = useState('todos'); // 'todos' | 'Armazon' | 'Accesorio' | 'bajo_stock'
  const [modoVista, setModoVista] = useState('tabla'); // 'tabla' | 'vitrina'
  const [imagenAmpliada, setImagenAmpliada] = useState(null);
  const [urlsImagenes, setUrlsImagenes] = useState({});
  const [imagenesFallidas, setImagenesFallidas] = useState({});
  const [imprimiendoD30Id, setImprimiendoD30Id] = useState(null);
  const firmasProcesadas = useRef(new Set());
  const inputFotoRef = useRef(null);

  // Cierre de imagen ampliada con tecla Escape
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && imagenAmpliada) {
        setImagenAmpliada(null);
      }
    };
    if (imagenAmpliada) {
      window.addEventListener('keydown', handleKeyDown);
      return () => window.removeEventListener('keydown', handleKeyDown);
    }
  }, [imagenAmpliada]);

  // Resolución controlada de URLs de Storage sin bucles de re-render
  useEffect(() => {
    const conFoto = (inventario || []).filter(item => {
      if (!item?.id || !item?.imagen_url) return false;
      const firma = `${item.id}:${item.imagen_url}`;
      return !firmasProcesadas.current.has(firma);
    });

    if (conFoto.length === 0) return;

    let vigente = true;
    conFoto.forEach(item => firmasProcesadas.current.add(`${item.id}:${item.imagen_url}`));

    void Promise.all(conFoto.map(async item => {
      const url = await resolverUrlImagenInventario(item.imagen_url);
      return url ? [item.id, url] : null;
    })).then(resultados => {
      if (!vigente) return;
      const nuevos = {};
      for (const par of resultados) {
        if (par) nuevos[par[0]] = par[1];
      }
      if (Object.keys(nuevos).length > 0) {
        setUrlsImagenes(prev => ({ ...prev, ...nuevos }));
      }
    });

    return () => { vigente = false; };
  }, [inventario]);

  const fotoDe = item => {
    if (!item || !item.imagen_url || imagenesFallidas[item.id]) return null;
    return urlsImagenes[item.id] || null;
  };

  const handleCancelarEdicion = () => {
    if (inputFotoRef.current) inputFotoRef.current.value = '';
    cancelarEdicionInventario();
  };

  const handleGuardar = async () => {
    await guardarItemInventario();
    if (inputFotoRef.current) inputFotoRef.current.value = '';
  };

  const handleImprimirD30 = async (item) => {
    if (imprimiendoD30Id === item.id) return;
    setImprimiendoD30Id(item.id);
    try {
      const { imprimirEtiquetaD30 } = await import('./d30Printer');
      await imprimirEtiquetaD30({
        codigo: item.codigo || 'S/C',
        precio: safeNum(item.precio)
      });
    } catch (err) {
      if (err.name !== 'NotFoundError') {
        mostrarAviso('Error con impresora D30: ' + (err.message || err), 'error');
      }
    } finally {
      setImprimiendoD30Id(null);
    }
  };

  const itemsFiltrados = useMemo(() => (inventario || []).filter(item => {
    if (!item) return false;
    if (filtroCategoria === 'Armazon' && safeString(item.categoria) !== 'Armazon') return false;
    if (filtroCategoria === 'Accesorio' && safeString(item.categoria) !== 'Accesorio') return false;
    if (filtroCategoria === 'bajo_stock' && safeNum(item.stock) > 2) return false;

    const term = busqueda.toLowerCase().trim();
    if (!term) return true;
    return safeString(item.codigo).toLowerCase().includes(term) ||
           safeString(item.tipo_armazon).toLowerCase().includes(term) ||
           safeString(item.nombre_accesorio).toLowerCase().includes(term) ||
           safeString(item.material).toLowerCase().includes(term) ||
           safeString(item.descripcion).toLowerCase().includes(term);
  }), [inventario, busqueda, filtroCategoria]);

  const {
    totalModelosArmazones, stockArmazones, armazonesConStock,
    totalModelosAccesorios, stockAccesorios, accesoriosConStock,
    totalBajoStock
  } = useMemo(() => {
    const modelosArmazones = (inventario || []).filter(i => safeString(i?.categoria) === 'Armazon');
    const modelosAccesorios = (inventario || []).filter(i => safeString(i?.categoria) === 'Accesorio');
    const bajoStock = (inventario || []).filter(i => i && safeNum(i.stock) <= 2).length;
    return {
      totalModelosArmazones: modelosArmazones.length,
      stockArmazones: modelosArmazones.reduce((acc, curr) => acc + safeNum(curr?.stock), 0),
      armazonesConStock: modelosArmazones.filter(i => safeNum(i?.stock) > 0).length,
      totalModelosAccesorios: modelosAccesorios.length,
      stockAccesorios: modelosAccesorios.reduce((acc, curr) => acc + safeNum(curr?.stock), 0),
      accesoriosConStock: modelosAccesorios.filter(i => safeNum(i?.stock) > 0).length,
      totalBajoStock: bajoStock,
    };
  }, [inventario]);

  const totalStockGeneral = stockArmazones + stockAccesorios;

  const etiquetaEstadoStock = (unidades) => {
    if (unidades <= 0) {
      return {
        texto: 'Agotado (0)',
        clase: 'bg-rose-50 text-rose-800 border-rose-200',
      };
    }
    if (unidades <= 2) {
      return {
        texto: `Stock bajo (${unidades})`,
        clase: 'bg-amber-50 text-amber-800 border-amber-200',
      };
    }
    return {
      texto: `${unidades} disp.`,
      clase: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    };
  };

  return (
    <div className="bg-white rounded-2xl shadow-sm p-4 sm:p-6 border border-slate-200/90 relative space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 pb-4 border-b border-slate-100">
        <div>
          <span className="text-[11px] font-black uppercase tracking-widest text-teal-700 block mb-0.5">
            Catálogo Óptico
          </span>
          <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
            Inventario de Armazones y Accesorios
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 font-medium mt-0.5">
            Gestiona existencias, medidas técnicas, etiquetas con código de barras y exhibición en modo vitrina.
          </p>
        </div>

        <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200 self-start sm:self-auto shrink-0" role="group" aria-label="Modo de visualización del inventario">
          <button
            type="button"
            onClick={() => setModoVista('tabla')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
              modoVista === 'tabla' ? 'bg-white text-teal-800 shadow-2xs border border-slate-200/70' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Tabla rápida
          </button>
          <button
            type="button"
            onClick={() => setModoVista('vitrina')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
              modoVista === 'vitrina' ? 'bg-white text-teal-800 shadow-2xs border border-slate-200/70' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Modo vitrina
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-teal-50/70 p-4 rounded-2xl border border-teal-200/80 flex flex-col justify-center">
          <span className="text-xs font-bold text-teal-800 uppercase tracking-wider mb-1">Total Unidades en Stock</span>
          <span className="text-3xl font-black text-teal-950 tabular-nums">{totalStockGeneral}</span>
          <span className="text-xs text-teal-800/80 font-medium mt-0.5">Existencia física disponible</span>
        </div>

        <div className="bg-slate-50/80 p-4 rounded-2xl border border-slate-200/80 flex flex-col justify-center">
          <span className="text-xs font-bold text-slate-600 uppercase tracking-wider mb-1">Armazones</span>
          <span className="text-2xl font-black text-slate-900 tabular-nums">{stockArmazones} <span className="text-xs sm:text-sm font-bold text-slate-500">unid.</span></span>
          <span className="text-xs text-slate-500 font-semibold mt-0.5">{totalModelosArmazones} modelos · {armazonesConStock} disponibles</span>
        </div>

        <div className="bg-slate-50/80 p-4 rounded-2xl border border-slate-200/80 flex flex-col justify-center">
          <span className="text-xs font-bold text-slate-600 uppercase tracking-wider mb-1">Accesorios y Varios</span>
          <span className="text-2xl font-black text-slate-900 tabular-nums">{stockAccesorios} <span className="text-xs sm:text-sm font-bold text-slate-500">unid.</span></span>
          <span className="text-xs text-slate-500 font-semibold mt-0.5">{totalModelosAccesorios} tipos · {accesoriosConStock} disponibles</span>
        </div>

        <button
          type="button"
          onClick={() => setFiltroCategoria(prev => prev === 'bajo_stock' ? 'todos' : 'bajo_stock')}
          className={`text-left p-4 rounded-2xl border flex flex-col justify-center transition-all ${
            filtroCategoria === 'bajo_stock'
              ? 'bg-amber-50 border-amber-300 ring-1 ring-amber-200'
              : 'bg-slate-50/80 border-slate-200/80 hover:bg-amber-50/40'
          }`}
        >
          <span className="text-xs font-bold text-amber-800 uppercase tracking-wider mb-1">Reposición / Stock Bajo</span>
          <span className="text-2xl font-black text-slate-900 tabular-nums">{totalBajoStock} <span className="text-xs sm:text-sm font-bold text-slate-500">ítems</span></span>
          <span className="text-xs text-slate-500 font-semibold mt-0.5">Con 2 unidades o menos (clic para filtrar)</span>
        </button>
      </div>

      {esAdmin ? (
        <div className="bg-slate-50/80 p-4 sm:p-6 rounded-2xl border border-slate-200/90">
          <div className="flex items-center justify-between gap-2 mb-4 pb-2.5 border-b border-slate-200/80">
            <h3 className="font-black text-slate-900 text-sm sm:text-base uppercase tracking-wider flex items-center gap-2">
              {editandoInvId ? <IconoEditar className="w-4 h-4 text-teal-700" /> : <IconoMas className="w-4 h-4 text-teal-700" />}
              <span>{editandoInvId ? 'Editando Producto Seleccionado' : 'Registrar Nuevo Producto en Catálogo'}</span>
            </h3>
            {editandoInvId && (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                Modo edición activo
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-4">
            <div>
              <label htmlFor="inv-categoria" className="block text-xs font-bold text-slate-700 mb-1">Categoría</label>
              <select id="inv-categoria" name="categoria" aria-label="Categoría del producto" value={safeString(nuevoItemInv.categoria)} onChange={manejarCambioInv} className="w-full p-2.5 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-teal-500 text-sm font-bold text-teal-900 bg-white">
                <option value="Armazon">Armazón</option>
                <option value="Accesorio">Accesorio / Varios</option>
              </select>
            </div>

            {nuevoItemInv.categoria === 'Armazon' ? (
              <>
                <div>
                  <label htmlFor="inv-codigo" className="block text-xs font-bold text-slate-700 mb-1">Código / Referencia</label>
                  <input id="inv-codigo" name="codigo" aria-label="Código del producto" value={safeString(nuevoItemInv.codigo)} onChange={manejarCambioInv} className="w-full p-2.5 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-teal-500 text-sm uppercase font-bold text-slate-900 bg-white" placeholder="Ej: MIRAFLEX 4017" />
                </div>
                <div>
                  <label htmlFor="inv-tipo-armazon" className="block text-xs font-bold text-slate-700 mb-1">Tipo de Montura</label>
                  <select id="inv-tipo-armazon" name="tipo_armazon" aria-label="Tipo de armazón" value={safeString(nuevoItemInv.tipo_armazon)} onChange={manejarCambioInv} className="w-full p-2.5 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-teal-500 text-sm text-slate-900 bg-white">
                    <option value="">Seleccionar...</option>
                    <option value="Completo">Aro Completo</option>
                    <option value="Semi al Aire">Semi al Aire (Ranurado)</option>
                    <option value="Al Aire">Al Aire (Perforado)</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="inv-material" className="block text-xs font-bold text-slate-700 mb-1">Material</label>
                  <input id="inv-material" name="material" aria-label="Material del armazón" value={safeString(nuevoItemInv.material)} onChange={manejarCambioInv} className="w-full p-2.5 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-teal-500 text-sm text-slate-900 bg-white" placeholder="Ej: TR90, Acetato, Titanio..." />
                </div>

                <div className="md:col-span-2 bg-white p-3 rounded-xl border border-slate-200 flex flex-col mt-1">
                  <span className="text-xs font-bold text-slate-700 mb-2">Medidas del Armazón en milímetros (mm):</span>
                  <div className="flex flex-wrap gap-2">
                    <input name="param_horizontal" inputMode="decimal" aria-label="Parámetro horizontal" value={safeString(nuevoItemInv.param_horizontal)} onChange={manejarCambioInv} className="flex-1 min-w-[55px] p-1.5 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-teal-500 text-xs text-center text-slate-900 font-semibold tabular-nums" placeholder="Horiz." title="Ancho Horizontal del Aro"/>
                    <input name="param_puente" inputMode="decimal" aria-label="Puente" value={safeString(nuevoItemInv.param_puente)} onChange={manejarCambioInv} className="flex-1 min-w-[55px] p-1.5 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-teal-500 text-xs text-center text-slate-900 font-semibold tabular-nums" placeholder="Puente" title="Puente Nasal"/>
                    <input name="param_vertical" inputMode="decimal" aria-label="Parámetro vertical" value={safeString(nuevoItemInv.param_vertical)} onChange={manejarCambioInv} className="flex-1 min-w-[55px] p-1.5 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-teal-500 text-xs text-center text-slate-900 font-semibold tabular-nums" placeholder="Verti." title="Alto Vertical del Aro"/>
                    <input name="param_diagonal" inputMode="decimal" aria-label="Diámetro diagonal" value={safeString(nuevoItemInv.param_diagonal)} onChange={manejarCambioInv} className="flex-1 min-w-[55px] p-1.5 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-teal-500 text-xs text-center text-slate-900 font-semibold tabular-nums" placeholder="D.May" title="Diámetro Mayor"/>
                    <input name="param_frontal" aria-label="Frente" value={safeString(nuevoItemInv.param_frontal)} onChange={manejarCambioInv} className="flex-1 min-w-[65px] p-1.5 border border-teal-200 rounded-lg outline-none focus:ring-2 focus:ring-teal-500 text-xs text-center bg-teal-50/50 text-slate-900 font-bold focus:bg-white tabular-nums" placeholder="Frente" title="Ancho Total Frontal"/>
                    <input name="param_varillas" aria-label="Varillas" value={safeString(nuevoItemInv.param_varillas)} onChange={manejarCambioInv} className="flex-1 min-w-[65px] p-1.5 border border-teal-200 rounded-lg outline-none focus:ring-2 focus:ring-teal-500 text-xs text-center bg-teal-50/50 text-slate-900 font-bold focus:bg-white tabular-nums" placeholder="Varillas" title="Largo de Varillas"/>
                  </div>
                </div>

                <div className="md:col-span-2 mt-1">
                  <label htmlFor="inv-descripcion" className="block text-xs font-bold text-slate-700 mb-1">Color y Detalles Visuales</label>
                  <input id="inv-descripcion" name="descripcion" aria-label="Descripción del armazón" value={safeString(nuevoItemInv.descripcion)} onChange={manejarCambioInv} className="w-full p-2.5 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-teal-500 text-sm bg-white text-slate-900 h-[44px]" placeholder="Ej: Negro mate con dorado, plaquetas de silicona..." />
                </div>
              </>
            ) : (
              <>
                <div className="md:col-span-2">
                  <label htmlFor="inv-nombre-accesorio" className="block text-xs font-bold text-slate-700 mb-1">Nombre del Accesorio</label>
                  <input id="inv-nombre-accesorio" name="nombre_accesorio" aria-label="Nombre del accesorio" value={safeString(nuevoItemInv.nombre_accesorio)} onChange={manejarCambioInv} className="w-full p-2.5 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-teal-500 text-sm font-bold uppercase text-slate-900 bg-white" placeholder="Ej: Estuche Rígido, Líquido Limpiador..." />
                </div>
                <div>
                  <label htmlFor="inv-caracteristica" className="block text-xs font-bold text-slate-700 mb-1">Presentación / Característica</label>
                  <input id="inv-caracteristica" name="caracteristica" aria-label="Característica del accesorio" value={safeString(nuevoItemInv.caracteristica)} onChange={manejarCambioInv} className="w-full p-2.5 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-teal-500 text-sm text-slate-900 bg-white" placeholder="Ej: Microfibra, 60 ml..." />
                </div>
              </>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 border-t border-slate-200/80 pt-4 mt-2">
            <div>
              <label htmlFor="inv-costo" className="block text-xs font-bold text-slate-700 mb-1">Costo de Compra ($)</label>
              <input id="inv-costo" type="number" step="0.01" name="costo_compra" aria-label="Costo de compra" value={safeString(nuevoItemInv.costo_compra)} onChange={manejarCambioInv} className="w-full p-2.5 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-teal-500 text-sm text-slate-800 font-bold bg-white tabular-nums" />
            </div>
            <div>
              <label htmlFor="inv-precio" className="block text-xs font-bold text-slate-700 mb-1">Precio Venta PVP ($)</label>
              <input id="inv-precio" type="number" step="0.01" name="precio" aria-label="Precio de venta" value={safeString(nuevoItemInv.precio)} onChange={manejarCambioInv} className="w-full p-2.5 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-teal-500 text-sm text-teal-800 font-black bg-white tabular-nums" />
            </div>
            <div>
              <label htmlFor="inv-stock" className="block text-xs font-bold text-slate-700 mb-1">Unidades en Stock</label>
              <input id="inv-stock" type="number" name="stock" aria-label="Cantidad en stock" value={safeString(nuevoItemInv.stock)} onChange={manejarCambioInv} className="w-full p-2.5 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-teal-500 text-sm font-bold text-slate-900 bg-white tabular-nums" />
            </div>
            <div>
              <label htmlFor="inv-foto" className="block text-xs font-bold text-slate-700 mb-1">Fotografía (Opcional)</label>
              <input id="inv-foto" ref={inputFotoRef} type="file" accept="image/*" aria-label="Seleccionar foto del producto" onChange={(e) => setImagenSeleccionada(e.target.files[0] || null)} className="w-full text-xs text-slate-700 file:mr-2 file:py-2 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-teal-50 file:text-teal-800 hover:file:bg-teal-100" />
            </div>
          </div>

          <div className="mt-5 flex flex-col sm:flex-row justify-end gap-2.5">
            {editandoInvId && (
              <button type="button" onClick={handleCancelarEdicion} className="px-5 py-2.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-xl font-bold text-xs sm:text-sm transition-colors">
                Cancelar edición
              </button>
            )}
            <button type="button" onClick={handleGuardar} disabled={cargandoImagen} className={`px-7 py-2.5 rounded-xl font-bold text-xs sm:text-sm text-white shadow-sm transition-all ${cargandoImagen ? 'bg-slate-400 cursor-not-allowed' : 'bg-teal-700 hover:bg-teal-800 active:scale-95'}`}>
              {cargandoImagen ? 'Guardando Producto...' : editandoInvId ? 'Actualizar Producto' : 'Guardar Producto'}
            </button>
          </div>
        </div>
      ) : (
        <div role="note" className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-xs sm:text-sm text-slate-600 font-semibold">
          Modo consulta: solo usuarios con rol administrador pueden agregar, editar o eliminar productos del catálogo.
        </div>
      )}

      {/* Buscador y filtros rápidos de categoría */}
      <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
        <div className="relative flex-1">
          <IconoBuscar className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            aria-label="Buscar producto por código, tipo, detalle o nombre"
            placeholder="Buscar por código, modelo, material, color o nombre..."
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            className="w-full pl-10 pr-3.5 py-2.5 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-teal-500 shadow-2xs text-sm font-medium text-slate-900 bg-slate-50/80 focus:bg-white placeholder:text-slate-400"
          />
        </div>

        <div className="inline-flex flex-wrap rounded-xl bg-slate-100 p-1 border border-slate-200 self-start">
          {[
            { id: 'todos', label: `Todos (${inventario.length})` },
            { id: 'Armazon', label: `Armazones (${totalModelosArmazones})` },
            { id: 'Accesorio', label: `Accesorios (${totalModelosAccesorios})` },
            { id: 'bajo_stock', label: `Stock bajo (${totalBajoStock})` },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFiltroCategoria(f.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                filtroCategoria === f.id
                  ? 'bg-white text-teal-800 shadow-2xs border border-slate-200/70'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {modoVista === 'vitrina' ? (
        <div>
          {itemsFiltrados.length === 0 ? (
            <div className="p-10 text-center bg-slate-50/70 rounded-2xl border border-dashed border-slate-300 text-slate-600 font-semibold text-sm">
              No hay productos que coincidan con la búsqueda o filtro seleccionado.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {itemsFiltrados.map((item) => {
                const esArmazon = safeString(item.categoria) === 'Armazon';
                const estStock = etiquetaEstadoStock(safeNum(item.stock));
                const urlFoto = fotoDe(item);
                return (
                  <div
                    key={item.id}
                    className="border border-slate-200/90 rounded-2xl bg-white overflow-hidden shadow-2xs hover:shadow-md transition-all flex flex-col justify-between"
                  >
                    <div>
                      <div className="relative h-44 bg-slate-50 border-b border-slate-100 flex items-center justify-center overflow-hidden">
                        {urlFoto ? (
                          <img
                            src={urlFoto}
                            alt={`Foto de ${safeString(item.nombre_accesorio) || safeString(item.codigo) || 'producto'}`}
                            className="w-full h-full object-cover cursor-pointer hover:scale-105 transition-transform"
                            onClick={() => setImagenAmpliada(urlFoto)}
                            onError={() => setImagenesFallidas(prev => (prev[item.id] ? prev : { ...prev, [item.id]: true }))}
                            title="Clic para ampliar fotografía"
                          />
                        ) : (
                          <div className="flex flex-col items-center justify-center text-slate-400 gap-1.5">
                            <IconoInventario className="w-9 h-9 text-slate-300" />
                            <span className="text-[11px] font-semibold">
                              {item.imagen_url ? 'Foto guardada localmente' : 'Sin fotografía'}
                            </span>
                          </div>
                        )}

                        <span className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-white/95 text-slate-700 border border-slate-200 shadow-2xs">
                          {esArmazon ? 'Armazón' : 'Accesorio'}
                        </span>
                        <span className={`absolute top-2.5 right-2.5 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border shadow-2xs ${estStock.clase}`}>
                          {estStock.texto}
                        </span>
                      </div>

                      <div className="p-4 space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <h4 className="font-black text-slate-900 text-sm leading-snug">
                            {esArmazon ? safeString(item.codigo) : safeString(item.nombre_accesorio)}
                          </h4>
                          <span className="font-black text-teal-800 text-base tabular-nums shrink-0">
                            ${safeNum(item.precio).toFixed(2)}
                          </span>
                        </div>

                        {esArmazon ? (
                          <>
                            <p className="text-xs text-slate-600 font-semibold">
                              {[safeString(item.tipo_armazon), safeString(item.material)].filter(Boolean).join(' · ') || 'Montura óptica'}
                            </p>
                            {(item.param_horizontal || item.param_puente || item.param_frontal) && (
                              <p className="text-[11px] text-slate-500 font-medium tabular-nums">
                                {[
                                  item.param_horizontal && `${item.param_horizontal}□${item.param_puente || '—'}`,
                                  item.param_frontal && `Frente ${item.param_frontal}mm`,
                                  item.param_varillas && `Var. ${item.param_varillas}mm`,
                                ].filter(Boolean).join(' · ')}
                              </p>
                            )}
                            {item.descripcion && (
                              <p className="text-xs text-slate-500 line-clamp-2">{safeString(item.descripcion)}</p>
                            )}
                          </>
                        ) : (
                          <p className="text-xs text-slate-600 font-medium">{safeString(item.caracteristica) || 'Accesorio óptico'}</p>
                        )}
                      </div>
                    </div>

                    <div className="px-4 py-3 bg-slate-50/80 border-t border-slate-100 flex flex-wrap gap-1.5 justify-between items-center">
                      {esArmazon ? (
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleImprimirD30(item)}
                            disabled={imprimiendoD30Id === item.id}
                            className="bg-slate-900 text-white px-2.5 py-1 min-h-8 rounded-lg text-[11px] font-bold hover:bg-slate-800 transition-colors disabled:opacity-50"
                            title="Imprimir en rotuladora Phomemo D30 vía Bluetooth"
                          >
                            {imprimiendoD30Id === item.id ? 'Conectando...' : 'D30'}
                          </button>
                          <button
                            type="button"
                            onClick={() => imprimirEtiqueta(item)}
                            className="bg-white text-slate-700 border border-slate-200 px-2.5 py-1 min-h-8 rounded-lg text-[11px] font-bold hover:bg-slate-100 transition-colors inline-flex items-center gap-1"
                            title="Imprimir Etiqueta Mariposa estándar"
                          >
                            <IconoImprimir className="w-3 h-3" />
                            <span>Etiqueta</span>
                          </button>
                        </div>
                      ) : <span />}

                      {esAdmin && (
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => cargarParaEditarInventario(item)}
                            className="bg-white text-slate-700 border border-slate-200 hover:bg-slate-100 px-2.5 py-1 min-h-8 rounded-lg text-[11px] font-bold transition-colors"
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            onClick={() => eliminarItemInventario(item.id)}
                            className="bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 px-2.5 py-1 min-h-8 rounded-lg text-[11px] font-bold transition-colors"
                          >
                            Eliminar
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto border border-slate-200 rounded-2xl shadow-2xs">
          <table className="w-full text-left text-xs sm:text-sm bg-white min-w-[700px]">
            <thead className="bg-slate-50 text-slate-700 border-b border-slate-200 text-xs uppercase tracking-wider">
              <tr>
                <th className="p-3 w-16 font-extrabold">Foto</th>
                <th className="p-3 font-extrabold">Categoría</th>
                <th className="p-3 font-extrabold">Modelo y Especificaciones</th>
                <th className="p-3 text-center font-extrabold">Existencia</th>
                <th className="p-3 font-extrabold">PVP</th>
                <th className="p-3 text-center font-extrabold">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {itemsFiltrados.map(item => {
                const esArmazon = safeString(item.categoria) === 'Armazon';
                const estStock = etiquetaEstadoStock(safeNum(item.stock));
                return (
                  <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="p-3 w-16">
                      {fotoDe(item) ? (
                        <img
                          src={fotoDe(item)}
                          alt={`Foto de ${safeString(item.nombre_accesorio) || safeString(item.codigo) || 'producto'}`}
                          className="w-11 h-11 object-cover rounded-xl shadow-2xs border border-slate-200 cursor-pointer hover:opacity-85 transition-opacity"
                          onClick={() => setImagenAmpliada(fotoDe(item))}
                          onError={() => setImagenesFallidas(prev => (prev[item.id] ? prev : { ...prev, [item.id]: true }))}
                          title="Clic para agrandar"
                        />
                      ) : (
                        <div
                          className="w-11 h-11 bg-slate-100 rounded-xl flex items-center justify-center text-slate-500 text-[10px] border border-slate-200 text-center leading-tight px-0.5 font-semibold"
                          title={item.imagen_url ? 'La foto está guardada localmente pendiente de subida' : 'Este producto no tiene foto'}
                        >
                          {item.imagen_url ? 'Local' : 'Sin foto'}
                        </div>
                      )}
                    </td>
                    <td className="p-3">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold border ${esArmazon ? 'bg-teal-50 text-teal-800 border-teal-200' : 'bg-slate-100 text-slate-700 border-slate-200'}`}>
                        {esArmazon ? 'Armazón' : 'Accesorio'}
                      </span>
                    </td>
                    <td className="p-3">
                      {esArmazon ? (
                        <>
                          <div className="font-black text-slate-900">{safeString(item.codigo)}</div>
                          <div className="text-xs text-slate-600 font-semibold">
                            {[safeString(item.tipo_armazon), safeString(item.material)].filter(Boolean).join(' · ')}
                          </div>
                          {(item.param_frontal || item.param_horizontal) && (
                            <div className="text-[11px] text-slate-500 font-medium mt-0.5 tabular-nums">
                              {[
                                item.param_horizontal && `Aro ${item.param_horizontal}mm`,
                                item.param_puente && `Puente ${item.param_puente}mm`,
                                item.param_frontal && `Frente ${item.param_frontal}mm`,
                                item.param_varillas && `Varillas ${item.param_varillas}mm`,
                              ].filter(Boolean).join(' · ')}
                            </div>
                          )}
                          {item.descripcion && <div className="text-xs text-slate-500 mt-0.5">{safeString(item.descripcion)}</div>}
                        </>
                      ) : (
                        <>
                          <div className="font-black text-slate-900">{safeString(item.nombre_accesorio)}</div>
                          <div className="text-xs text-slate-600 font-medium">{safeString(item.caracteristica)}</div>
                        </>
                      )}
                    </td>
                    <td className="p-3 text-center">
                      <span className={`px-2.5 py-0.5 rounded-full font-extrabold text-xs border tabular-nums ${estStock.clase}`}>
                        {estStock.texto}
                      </span>
                    </td>
                    <td className="p-3 font-black text-teal-800 tabular-nums">${safeNum(item.precio).toFixed(2)}</td>
                    <td className="p-3 text-center">
                      <div className="flex flex-wrap gap-1.5 justify-center items-center">
                        {esArmazon && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleImprimirD30(item)}
                              disabled={imprimiendoD30Id === item.id}
                              className="bg-slate-900 text-white px-2.5 py-1 min-h-8 rounded-lg text-xs font-bold hover:bg-slate-800 active:scale-95 transition-all shadow-2xs flex items-center gap-1 disabled:opacity-50"
                              title="Imprimir en rotuladora Phomemo D30 vía Bluetooth"
                            >
                              {imprimiendoD30Id === item.id ? 'Conectando...' : 'D30'}
                            </button>
                            <button
                              type="button"
                              onClick={() => imprimirEtiqueta(item)}
                              className="bg-white text-slate-700 border border-slate-200 px-2.5 py-1 min-h-8 rounded-lg text-xs font-bold hover:bg-slate-50 transition-colors shadow-2xs inline-flex items-center gap-1"
                              title="Imprimir Etiqueta Mariposa estándar"
                            >
                              <IconoImprimir className="w-3.5 h-3.5 text-slate-500" />
                              <span>Etiqueta</span>
                            </button>
                          </>
                        )}
                        {esAdmin && (
                          <>
                            <button type="button" onClick={() => cargarParaEditarInventario(item)} className="bg-white text-slate-700 border border-slate-200 hover:bg-slate-50 px-2.5 py-1 min-h-8 rounded-lg text-xs font-bold transition-colors shadow-2xs inline-flex items-center gap-1">
                              <IconoEditar className="w-3 h-3" />
                              <span>Editar</span>
                            </button>
                            <button type="button" onClick={() => eliminarItemInventario(item.id)} className="bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 px-2.5 py-1 min-h-8 rounded-lg text-xs font-bold transition-colors shadow-2xs inline-flex items-center gap-1">
                              <IconoBorrar className="w-3 h-3" />
                              <span>Eliminar</span>
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {itemsFiltrados.length === 0 && (
            <div className="p-8 text-center text-slate-500 font-semibold text-sm">
              No hay productos que coincidan con la búsqueda o categoría seleccionada.
            </div>
          )}
        </div>
      )}

      {imagenAmpliada && (
        <div
          className="fixed inset-0 bg-slate-950/85 z-50 flex items-center justify-center p-4 backdrop-blur-xs cursor-pointer isolate"
          onClick={() => setImagenAmpliada(null)}
        >
          <div className="relative max-w-4xl w-full max-h-[90vh] flex flex-col items-center justify-center" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="absolute -top-12 right-0 text-white font-black text-base hover:text-rose-300 bg-slate-900/80 border border-white/15 w-10 h-10 rounded-full flex items-center justify-center transition-colors shadow-lg"
              onClick={() => setImagenAmpliada(null)}
              aria-label="Cerrar imagen ampliada"
            >
              <span aria-hidden="true">✕</span>
            </button>
            <img
              src={imagenAmpliada}
              onError={() => setImagenAmpliada(null)}
              alt="Imagen ampliada del producto"
              className="max-w-full max-h-[85vh] object-contain rounded-2xl shadow-2xl border border-white/20 bg-white"
            />
          </div>
        </div>
      )}
    </div>
  );
}
