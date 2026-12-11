import { safeString, safeNum } from './utilidades';
import CombosTarifario from './CombosTarifario';
import { esCombo } from './combos';
import { IconoBuscar, IconoMas, IconoEditar, IconoBorrar } from './componentes/Iconos.jsx';

// Plantillas preconfiguradas basadas en la tabla técnica de índices y gamas de progresivos
const PLANTILLAS_RAPIDAS = [
  {
    etiqueta: '1.49 CR-39 (Estándar)',
    tipo_lente: 'Monofocal',
    material: 'Plástico',
    tratamiento: 'Ninguno / Blanco',
    rango_medida: '1.49 | Esf neutro a ±2.00 | Cil hasta -2.00 (Pot. máx ±3.00)',
    notas: 'Índice 1.49 - Grosor estándar'
  },
  {
    etiqueta: '1.56 Resina Media',
    tipo_lente: 'Monofocal',
    material: 'Reducido (1.61/1.67)',
    tratamiento: 'Antirreflejo Verde',
    rango_medida: '1.56 | Esf ±2.00 a ±3.00 | Cil hasta -3.00 (Pot. máx ±4.50)',
    notas: 'Índice 1.56 - Resina media'
  },
  {
    etiqueta: '1.59 Policarbonato',
    tipo_lente: 'Monofocal',
    material: 'Policarbonato',
    tratamiento: 'Antirreflejo Verde',
    rango_medida: '1.59 | Esf neutro a ±4.00 | Cil hasta -3.00 (Pot. máx ±4.50)',
    notas: 'Índice 1.59 - Alta resistencia a impactos'
  },
  {
    etiqueta: '1.67 Alto Índice',
    tipo_lente: 'Monofocal',
    material: 'Reducido (1.61/1.67)',
    tratamiento: 'Antirreflejo Azul',
    rango_medida: '1.67 | Esf ±4.00 a ±6.00 | Cil hasta -4.00 (Pot. máx ±7.00)',
    notas: 'Índice 1.67 - Delgado y estético'
  },
  {
    etiqueta: '1.74 Muy Alto Índice',
    tipo_lente: 'Monofocal',
    material: 'Hiperreducido (1.74)',
    tratamiento: 'Antirreflejo Azul',
    rango_medida: '1.74 | Esf ±6.00 a ±10.00 | Cil hasta -4.00 (Pot. máx > ±7.00)',
    notas: 'Índice 1.74 - Máxima delgadez'
  },
  {
    etiqueta: 'Progresivo Convencional',
    tipo_lente: 'Progresivo',
    material: 'Plástico',
    tratamiento: 'Ninguno / Blanco',
    rango_medida: 'Gama Convencional 1.49 | Esf neutro a ±2.00 | Cil hasta -2.00',
    notas: 'Marca blanca - Tallado tradicional'
  },
  {
    etiqueta: 'Progresivo Gama Media (Digital)',
    tipo_lente: 'Progresivo',
    material: 'Policarbonato',
    tratamiento: 'Antirreflejo Verde',
    rango_medida: 'Gama Media Digital 1.59 | Esf neutro a ±4.00 | Cil hasta -3.00',
    notas: 'Marca blanca - Digital Freeform'
  },
  {
    etiqueta: 'Progresivo Gama Alta (HD Amplio)',
    tipo_lente: 'Progresivo',
    material: 'Policarbonato',
    tratamiento: 'Filtro Azul (Blue Block)',
    rango_medida: 'Gama Alta HD 1.59 | Campo Amplio | Cil hasta -3.00',
    notas: 'Marca blanca - Digital HD cara interna'
  }
];

export default function Tarifario({
  nuevoPrecio, setNuevoPrecio, precioInicial, editandoPrecioId, setEditandoPrecioId,
  manejarCambioPrecio, guardarPrecio, busquedaPrecio, setBusquedaPrecio,
  listaPreciosFiltrada = [], cargarParaEditarPrecio, eliminarPrecio,
  listaPrecios = [], guardarCombo, esAdmin = false
}) {

  const filasDeTarifario = (listaPreciosFiltrada || []).filter(item => !esCombo(item));

  const aplicarPlantilla = (p) => {
    setNuevoPrecio(prev => ({
      ...prev,
      tipo_lente: p.tipo_lente,
      material: p.material,
      tratamiento: p.tratamiento,
      rango_medida: p.rango_medida,
      notas: p.notas
    }));
  };

  return (
    <div className="bg-white rounded-2xl shadow-xs p-4 sm:p-6 border border-slate-200/90 space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 sm:gap-4">
        <div>
          <span className="text-[11px] font-extrabold uppercase tracking-widest text-teal-700">Precios y Paquetes</span>
          <h2 className="text-xl sm:text-2xl font-black text-slate-900">Tarifario Óptico y Combos</h2>
          <p className="text-xs sm:text-sm text-slate-500">Consulta y configura tarifas base por tipo de lente, material, tratamiento e índice técnico.</p>
        </div>
        {editandoPrecioId && (
          <button 
            type="button" 
            onClick={() => { setNuevoPrecio(precioInicial); setEditandoPrecioId(null); }} 
            className="w-full sm:w-auto bg-gray-500 hover:bg-gray-600 text-white px-4 py-2 rounded-lg font-bold text-xs sm:text-sm transition-colors"
          >
            Cancelar Edición
          </button>
        )}
      </div>

      {esAdmin ? (
      <>
      {/* Bloque de Plantillas Rápidas */}
      <div className="bg-slate-50/80 p-3.5 sm:p-4 rounded-2xl border border-slate-200/90">
        <span className="block text-xs font-black text-slate-700 uppercase tracking-wider mb-2">
          Plantillas rápidas (Autocompletar tarifa técnica en 1 clic):
        </span>
        <div className="flex flex-wrap gap-1.5 sm:gap-2">
          {PLANTILLAS_RAPIDAS.map((p, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => aplicarPlantilla(p)}
              className="px-2.5 py-1 text-xs font-semibold rounded-xl bg-white border border-slate-200 text-slate-800 hover:bg-teal-50 hover:border-teal-300 hover:text-teal-900 shadow-2xs transition-colors"
            >
              + {p.etiqueta}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-slate-50/80 p-4 sm:p-5 rounded-2xl border border-slate-200/90">
        <h3 className="font-black text-slate-900 mb-3 text-sm uppercase tracking-wider flex items-center gap-2">
          {editandoPrecioId ? <IconoEditar className="w-4 h-4 text-teal-700" /> : <IconoMas className="w-4 h-4 text-teal-700" />}
          <span>{editandoPrecioId ? 'Editar Tarifa Sugerida' : 'Agregar Nueva Tarifa al Catálogo'}</span>
        </h3>
        
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4 mb-3">
          <div>
            <label htmlFor="tf-tipo-lente" className="block text-xs font-bold text-slate-700 mb-1">Tipo de Lente</label>
            <select id="tf-tipo-lente" name="tipo_lente" value={nuevoPrecio.tipo_lente} onChange={manejarCambioPrecio} className="w-full p-2.5 bg-white border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-teal-500 text-xs sm:text-sm font-semibold text-slate-900">
              <option value="Monofocal">Monofocal</option>
              <option value="Bifocal">Bifocal</option>
              <option value="Ocupacional">Ocupacional</option>
              <option value="Progresivo">Progresivo</option>
              <option value="Lente de Contacto">Lente de Contacto</option>
            </select>
          </div>

          <div>
            <label htmlFor="tf-material" className="block text-xs font-bold text-slate-700 mb-1">Material / Índice</label>
            <select id="tf-material" name="material" value={nuevoPrecio.material} onChange={manejarCambioPrecio} className="w-full p-2.5 bg-white border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-teal-500 text-xs sm:text-sm font-semibold text-slate-900">
              <option value="Plástico">Plástico (CR-39 / 1.49)</option>
              <option value="Policarbonato">Policarbonato (1.59)</option>
              <option value="Reducido (1.61/1.67)">Reducido (1.56 / 1.61 / 1.67)</option>
              <option value="Hiperreducido (1.74)">Hiperreducido (1.74)</option>
              <option value="Mineral / Vidrio">Mineral / Vidrio</option>
              <option value="Otros">Otros</option>
            </select>
          </div>

          <div>
            <label htmlFor="tf-tratamiento" className="block text-xs font-bold text-slate-700 mb-1">Tratamiento</label>
            <select id="tf-tratamiento" name="tratamiento" value={nuevoPrecio.tratamiento} onChange={manejarCambioPrecio} className="w-full p-2.5 bg-white border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-teal-500 text-xs sm:text-sm font-semibold text-slate-900">
              <option value="Ninguno / Blanco">Ninguno / Blanco</option>
              <option value="Antirreflejo Verde">Antirreflejo Verde</option>
              <option value="Antirreflejo Azul">Antirreflejo Azul</option>
              <option value="Filtro Azul (Blue Block)">Filtro Azul (Blue Block)</option>
              <option value="Fotocromático">Fotocromático</option>
              <option value="Transition">Transition</option>
              <option value="Tinturado">Tinturado</option>
              <option value="Polarizado">Polarizado</option>
            </select>
          </div>

          <div>
            <label htmlFor="tf-rango" className="block text-xs font-bold text-slate-700 mb-1">Rango Dióptrico / Graduación</label>
            <input 
              id="tf-rango" 
              name="rango_medida" 
              list="sugerencias-rangos"
              value={nuevoPrecio.rango_medida} 
              onChange={manejarCambioPrecio} 
              type="text" 
              className="w-full p-2.5 bg-white border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-teal-500 text-xs sm:text-sm text-slate-900 font-medium" 
              placeholder="Ej: 1.56 | Esf ±2 a ±3 | Cil hasta -3" 
            />
            <datalist id="sugerencias-rangos">
              <option value="1.49 | Esf neutro a ±2.00 | Cil hasta -2.00 (Pot. máx ±3.00)" />
              <option value="1.56 | Esf ±2.00 a ±3.00 | Cil hasta -3.00 (Pot. máx ±4.50)" />
              <option value="1.59 | Esf neutro a ±4.00 | Cil hasta -3.00 (Pot. máx ±4.50)" />
              <option value="1.67 | Esf ±4.00 a ±6.00 | Cil hasta -4.00 (Pot. máx ±7.00)" />
              <option value="1.74 | Esf ±6.00 a ±10.00 | Cil hasta -4.00 (Pot. máx > ±7.00)" />
              <option value="Gama Convencional 1.49 | Esf neutro a ±2.00 | Cil hasta -2.00" />
              <option value="Gama Media Digital 1.59 | Esf neutro a ±4.00 | Cil hasta -3.00" />
              <option value="Gama Alta HD 1.59 | Campo Amplio | Cil hasta -3.00" />
            </datalist>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4 items-end">
          <div>
            <label htmlFor="tf-costo-lab" className="block text-xs font-bold text-slate-700 mb-1">Costo Laboratorio ($)</label>
            <input id="tf-costo-lab" name="costo_laboratorio" min="0" step="0.01" value={nuevoPrecio.costo_laboratorio} onChange={manejarCambioPrecio} type="number" className="w-full p-2.5 bg-white border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-teal-500 text-xs sm:text-sm font-bold text-slate-800 tabular-nums" placeholder="Ej: 12.00" />
          </div>

          <div>
            <label htmlFor="tf-precio-sug" className="block text-xs font-bold text-teal-800 mb-1">Precio Venta Sugerido ($)</label>
            <input id="tf-precio-sug" name="precio_sugerido" min="0" step="0.01" value={nuevoPrecio.precio_sugerido} onChange={manejarCambioPrecio} type="number" className="w-full p-2.5 bg-white border border-teal-300 rounded-xl outline-none focus:ring-2 focus:ring-teal-500 text-xs sm:text-sm font-black text-teal-800 tabular-nums" placeholder="Ej: 45.00" />
          </div>

          <div>
            <label htmlFor="tf-notas" className="block text-xs font-bold text-slate-700 mb-1">Notas / Laboratorio</label>
            <input id="tf-notas" name="notas" value={nuevoPrecio.notas} onChange={manejarCambioPrecio} type="text" className="w-full p-2.5 bg-white border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-teal-500 text-xs sm:text-sm text-slate-900" placeholder="Ej: Lab Servióptica / 3 días" />
          </div>

          <div>
            <button 
              type="button" 
              onClick={guardarPrecio} 
              className="w-full p-2.5 bg-teal-700 hover:bg-teal-800 active:scale-95 text-white font-bold rounded-xl text-xs sm:text-sm shadow-sm transition-all"
            >
              {editandoPrecioId ? 'Actualizar Tarifa' : 'Guardar en Tarifario'}
            </button>
          </div>
        </div>
      </div>
      </>
      ) : (
      <div role="note" className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-xs sm:text-sm text-slate-600 font-semibold">
        Modo consulta: solo usuarios con rol administrador pueden agregar, editar o eliminar tarifas.
      </div>
      )}

      <CombosTarifario
        listaPrecios={listaPrecios}
        guardarCombo={guardarCombo}
        eliminarPrecio={eliminarPrecio}
        esAdmin={esAdmin}
      />

      <div className="relative">
        <IconoBuscar className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input 
          type="text" 
          aria-label="Buscar tarifas registradas por lente, material, tratamiento o rango"
          placeholder="Buscar por lente, material, tratamiento, rango o índice (ej: 1.56, Progresivo, Fotocromático)..." 
          value={busquedaPrecio} 
          onChange={(e) => setBusquedaPrecio(e.target.value)} 
          className="w-full pl-10 pr-3.5 py-2.5 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-teal-500 shadow-2xs text-xs sm:text-sm text-slate-900 bg-slate-50/80 focus:bg-white placeholder:text-slate-400" 
        />
      </div>

      <div className="overflow-x-auto border border-slate-200 rounded-2xl shadow-2xs">
        <table className="w-full text-left border-collapse text-xs sm:text-sm min-w-[740px] bg-white">
          <thead>
            <tr className="bg-slate-50 text-slate-700 border-b border-slate-200 text-xs uppercase tracking-wider">
              <th className="p-3 font-extrabold">Tipo de Lente</th>
              <th className="p-3 font-extrabold">Material</th>
              <th className="p-3 font-extrabold">Tratamiento</th>
              <th className="p-3 font-extrabold">Rango / Medida</th>
              <th className="p-3 text-center font-extrabold">Costo Lab</th>
              <th className="p-3 text-center font-extrabold">PVP Sugerido</th>
              <th className="p-3 text-center font-extrabold">Margen</th>
              <th className="p-3 font-extrabold">Notas</th>
              <th className="p-3 text-center font-extrabold">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filasDeTarifario.map((item) => {
              const cLab = safeNum(item.costo_laboratorio);
              const pSug = safeNum(item.precio_sugerido);
              const ganancia = pSug - cLab;
              return (
                <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                  <td className="p-3 font-bold text-slate-900">{safeString(item.tipo_lente)}</td>
                  <td className="p-3 font-semibold text-slate-700">{safeString(item.material)}</td>
                  <td className="p-3">
                    <span className="bg-teal-50 text-teal-800 text-xs font-bold px-2.5 py-0.5 rounded-full border border-teal-200">
                      {safeString(item.tratamiento)}
                    </span>
                  </td>
                  <td className="p-3 text-slate-600 font-mono text-xs">{safeString(item.rango_medida) || 'Estándar'}</td>
                  <td className="p-3 text-center text-slate-600 font-bold tabular-nums">${cLab.toFixed(2)}</td>
                  <td className="p-3 text-center text-teal-800 font-black text-sm sm:text-base tabular-nums">${pSug.toFixed(2)}</td>
                  <td className={`p-3 text-center font-bold text-xs sm:text-sm tabular-nums ${ganancia >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                    {ganancia >= 0 ? `+$${ganancia.toFixed(2)}` : `-$${Math.abs(ganancia).toFixed(2)}`}
                  </td>
                  <td className="p-3 text-xs text-slate-500">{safeString(item.notas) || '—'}</td>
                  <td className="p-3 text-center">
                    <div className="flex justify-center gap-1.5">
                      {esAdmin && (
                        <>
                          <button 
                            type="button" 
                            onClick={() => cargarParaEditarPrecio(item)} 
                            className="text-xs bg-white text-slate-700 border border-slate-200 px-2.5 py-1 rounded-lg font-bold hover:bg-slate-50 transition-colors shadow-2xs inline-flex items-center gap-1"
                          >
                            <IconoEditar className="w-3 h-3" />
                            <span>Editar</span>
                          </button>
                          <button 
                            type="button" 
                            onClick={() => eliminarPrecio(item.id)} 
                            className="text-xs bg-rose-50 text-rose-700 border border-rose-200 px-2.5 py-1 rounded-lg font-bold hover:bg-rose-100 transition-colors shadow-2xs inline-flex items-center gap-1"
                          >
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
            {filasDeTarifario.length === 0 && (
              <tr>
                <td colSpan="9" className="p-8 text-center text-slate-500 font-semibold">
                  No hay tarifas de lentes registradas. Los combos promocionales se administran en el bloque superior.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}