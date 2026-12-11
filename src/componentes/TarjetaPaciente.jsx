// ---------------------------------------------------------------------------
// TARJETA DE UN PACIENTE (item de la lista principal del Historial)
// ---------------------------------------------------------------------------
// Extraida de ListaTarjetas y envuelta en memo: la lista puede llevar decenas
// de tarjetas con tablas clinicas, y antes cada latido del estado global de la
// app (un toast, un cambio de fase del sync) re-renderizaba las cincuenta.
// Para que el memo sirva, TODO lo que recibe debe ser estable entre renders:
// los callbacks vienen estabilizados con useCallback desde Historial/useGestor
// y el alias se pasa como booleano (no como el mapa completo, que cambia cada
// vez que se despliega un alias y romperia la comparacion de las demas).
// ---------------------------------------------------------------------------
import { memo } from 'react';
import { safeString, calcularEdad, calcularTiempoTranscurrido } from '../utilidades.js';
import { generarDiagnosticos, resumenConsulta } from '../historial.js';
import BotonComprobante from '../BotonComprobante.jsx';
import BotonEliminarPaciente from '../BotonEliminarPaciente.jsx';
import {
  IconoMas,
  IconoHistorial,
  IconoRecall,
  IconoImprimir,
  IconoEditar,
  IconoPedidos,
} from './Iconos.jsx';

const imprimirInforme = (...args) =>
  import('../impresiones.js').then(modulo => modulo.imprimirInforme(...args));

const imprimirRecetaSimple = (...args) =>
  import('../impresiones.js').then(modulo => modulo.imprimirRecetaSimple(...args));

const obtenerIniciales = (nombre) => {
  const partes = safeString(nombre)
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (partes.length === 0) return 'VP';
  if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
  return `${partes[0][0] || ''}${partes[1][0] || ''}`.toUpperCase();
};

function TarjetaPaciente({
  item,
  aliasVisible = false,
  toggleAlias,
  abrirExpedienteCompleto,
  cargarParaEditarClinico,
  iniciarNuevaConsulta,
  abrirPedido,
  enviarWhatsApp,
  manejarBorradoCompleto,
  confirmarAccion,
  esAdmin = false
}) {
  const prepararNuevaVenta = (itemActual) => {
    const itemParaNuevaVenta = {
      ...itemActual,
      pedido_id: '',
      estado: 'En laboratorio',
      venta: '',
      abono: '0',
      descuento: '0',
      codigo_armazon: '',
      tipo_lente: '',
      accesorio_id: '',
      _nueva_venta: true
    };
    abrirPedido(itemParaNuevaVenta);
  };

  // El try/catch protege SOLO el calculo de datos derivados (funciones puras
  // que pueden lanzar con un dato corrupto): el JSX va fuera, porque un try
  // alrededor del render no atraparia nada (para eso existe ErrorBoundary, que
  // envuelve la vista en App). Asi una ficha corrupta degrada su tarjeta, no
  // toda la pantalla.
  let datos;
  try {
    datos = {
      diagnosticos: generarDiagnosticos(item),
      resumen: resumenConsulta(item),
      edad: item?.fecha_nacimiento ? calcularEdad(item.fecha_nacimiento) : null,
      tiempo: calcularTiempoTranscurrido(item?.fecha_receta || item?.fecha)
    };
  } catch {
    return (
      <div
        key={item?.id || item?.cedula || 'paciente-error'}
        className="bg-rose-50 p-4 rounded-xl text-rose-700 font-bold border border-rose-200 mb-4"
      >
        Error visual al cargar paciente.
      </div>
    );
  }
  const { saldo: saldoPendiente, tieneDeuda, tienePedido, total: vFinal, descuento: desc } = datos.resumen;
  const { diagnosticos } = datos;
  const claveItem = safeString(item?.id) || safeString(item?.cedula) || 'paciente-sin-id';
  const esAnulado = safeString(item?.estado).trim().toLowerCase() === 'anulado';
  const tieneDeudaReal = tieneDeuda && !esAnulado;
  const nombrePaciente = safeString(item?.nombre) || 'Sin Nombre';
  const iniciales = obtenerIniciales(nombrePaciente);
  const dnpTexto =
    safeString(item?.dnp_od) || safeString(item?.dnp_oi)
      ? `${safeString(item?.dnp_od) || '—'} / ${safeString(item?.dnp_oi) || '—'} mm`
      : safeString(item?.dip)
      ? `${safeString(item.dip)} mm`
      : '';

  const tratamientosActivos = [
    item?.tratam_ar === 'SI' && 'AR Verde',
    item?.tratam_ar_azul === 'SI' && 'AR Azul',
    item?.tratam_azul === 'SI' && 'Filtro Azul',
    item?.tratam_foto === 'SI' && 'Fotocromático',
    item?.tratam_trans === 'SI' && 'Transition',
    item?.tratam_tinturado === 'SI' && 'Tinturado'
  ].filter(Boolean);

  const claseEstadoPedido =
    item?.estado === 'Entregado'
      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
      : item?.estado === 'Listo para Entrega'
      ? 'bg-sky-50 text-sky-800 border-sky-200'
      : esAnulado
      ? 'bg-rose-50 text-rose-800 border-rose-200'
      : 'bg-amber-50 text-amber-800 border-amber-200';

  return (
    <div
      data-tarjeta-paciente="true"
      className="border border-slate-200/90 bg-white p-4 sm:p-5 rounded-2xl shadow-2xs hover:shadow-md hover:border-slate-300/90 transition-all"
    >
      {/* Cabecera de ficha médica */}
      <div className="flex flex-col xl:flex-row justify-between items-start xl:items-center border-b border-slate-100 pb-4 mb-4 gap-3.5">
        <div className="flex items-start sm:items-center gap-3.5 min-w-0">
          <div
            className="w-11 h-11 rounded-xl bg-teal-50 text-teal-800 border border-teal-200/90 font-black text-sm tracking-tight hidden sm:flex items-center justify-center shrink-0 shadow-2xs"
            aria-hidden="true"
          >
            {iniciales}
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-2 sm:gap-2.5 flex-wrap">
              <h3 className="font-black text-lg sm:text-xl text-slate-900 tracking-tight">
                {nombrePaciente}
              </h3>

              {safeString(item?.alias) && (
                <button
                  type="button"
                  onClick={() => toggleAlias(claveItem)}
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 min-h-7 rounded-full text-[11px] font-bold transition-colors border ${
                    aliasVisible
                      ? 'bg-teal-50 text-teal-800 border-teal-300'
                      : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-teal-50 hover:text-teal-800'
                  }`}
                  title="Clic para ver u ocultar Alias"
                >
                  <span>{aliasVisible ? `Alias: ${safeString(item?.alias)}` : 'Ver alias'}</span>
                </button>
              )}

              {tieneDeudaReal && (
                <span className="bg-rose-50 text-rose-800 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border border-rose-200 inline-flex items-center gap-1.5 tabular-nums">
                  <span className="w-1.5 h-1.5 rounded-full bg-rose-600 shrink-0" aria-hidden="true" />
                  <span>Saldo pendiente: ${saldoPendiente.toFixed(2)}</span>
                </span>
              )}
            </div>

            <div className="text-xs text-slate-600 font-semibold mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
              {item?.cedula && (
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <span className="text-slate-400 font-bold uppercase text-[10px]">CI</span>
                  <span className="text-slate-800">{safeString(item.cedula)}</span>
                </span>
              )}
              {item?.telefono && (
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <span className="text-slate-400 font-bold uppercase text-[10px]">Tel</span>
                  <span className="text-slate-800">{safeString(item.telefono)}</span>
                </span>
              )}
              {datos.edad !== null && (
                <span className="inline-flex items-center gap-1">
                  <span className="text-slate-400 font-bold uppercase text-[10px]">Edad</span>
                  <span className="text-slate-800">{datos.edad} años</span>
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Barra de acciones clínicas y documentos */}
        <div className="flex flex-wrap gap-1.5 sm:gap-2 w-full xl:w-auto items-center">
          <button
            type="button"
            onClick={() => {
              if (typeof iniciarNuevaConsulta === 'function') {
                iniciarNuevaConsulta(item);
              } else {
                cargarParaEditarClinico(item);
              }
            }}
            className="text-xs bg-teal-700 text-white px-3 py-1.5 min-h-9 rounded-xl font-bold shadow-2xs hover:bg-teal-800 transition-colors inline-flex items-center gap-1.5"
            title="Registrar una nueva evaluación clínica a este paciente"
          >
            <IconoMas className="w-3.5 h-3.5" />
            <span>Nueva Consulta</span>
          </button>

          <button
            type="button"
            onClick={() => abrirExpedienteCompleto(item)}
            className="text-xs bg-white text-slate-700 border border-slate-200 px-3 py-1.5 min-h-9 rounded-xl font-bold shadow-2xs hover:bg-slate-50 hover:text-slate-900 transition-colors inline-flex items-center gap-1.5"
          >
            <IconoHistorial className="w-3.5 h-3.5 text-teal-700" />
            <span>Ver Evolución</span>
          </button>

          <button
            type="button"
            onClick={() => enviarWhatsApp(item)}
            className="text-xs bg-emerald-50 text-emerald-800 border border-emerald-200 px-3 py-1.5 min-h-9 rounded-xl font-bold shadow-2xs hover:bg-emerald-100 transition-colors inline-flex items-center gap-1.5"
          >
            <IconoRecall className="w-3.5 h-3.5 text-emerald-700" />
            <span>WhatsApp</span>
          </button>

          <div className="inline-flex border border-slate-200 rounded-xl overflow-hidden shadow-2xs bg-white">
            <button
              type="button"
              onClick={() => imprimirInforme(item)}
              className="text-xs text-slate-700 px-2.5 sm:px-3 py-1.5 min-h-9 font-bold hover:bg-slate-50 transition-colors inline-flex items-center gap-1.5"
              title="Imprimir informe optométrico A4"
            >
              <IconoImprimir className="w-3.5 h-3.5 text-slate-500" />
              <span>Informe</span>
            </button>
            <button
              type="button"
              onClick={() => imprimirRecetaSimple(item)}
              className="text-xs text-slate-700 px-2.5 sm:px-3 py-1.5 min-h-9 font-bold border-l border-slate-200 hover:bg-slate-50 transition-colors"
              title="Imprimir receta oftálmica A5"
            >
              Receta
            </button>
          </div>

          <button
            type="button"
            onClick={() => cargarParaEditarClinico(item)}
            aria-label="Editar o corregir esta consulta"
            className="text-xs bg-slate-50 text-slate-700 border border-slate-200 px-2.5 py-1.5 min-h-9 min-w-9 rounded-xl font-bold shadow-2xs hover:bg-slate-100 hover:text-slate-900 transition-colors inline-flex items-center justify-center"
            title="Editar / Corregir esta consulta"
          >
            <IconoEditar className="w-3.5 h-3.5" />
          </button>

          <BotonEliminarPaciente item={item} onEliminar={manejarBorradoCompleto} esAdmin={esAdmin} />
        </div>
      </div>

      {/* Paneles gemelos: Clínica RX + Detalle Comercial */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
        {/* Panel Clínico */}
        <div
          data-panel-clinico="true"
          className="bg-slate-50/80 p-3.5 sm:p-4 rounded-xl border border-slate-200/80 flex flex-col justify-between"
        >
          <div>
            <div className="flex justify-between items-center gap-2 mb-2.5 flex-wrap">
              <div className="flex items-center gap-2">
                <strong className="text-slate-900 text-sm font-black tracking-tight">
                  Última RX Clínica
                </strong>
                {dnpTexto && (
                  <span className="text-[10px] font-bold text-slate-600 bg-white px-2 py-0.5 rounded-md border border-slate-200 tabular-nums">
                    DNP {dnpTexto}
                  </span>
                )}
              </div>
              <span className="text-[11px] text-slate-600 font-bold bg-white px-2.5 py-0.5 rounded-lg border border-slate-200/90 tabular-nums">
                {safeString(item?.fecha_receta || item?.fecha)}
                {item?.fecha_receta && item.fecha_receta !== item.fecha
                  ? ` · Receta ${safeString(item.fecha_receta)}`
                  : datos.tiempo
                  ? ` · ${datos.tiempo}`
                  : ''}
              </span>
            </div>

            <div className="bg-white rounded-xl border border-slate-200/90 overflow-hidden shadow-2xs">
              <table className="w-full text-center text-xs sm:text-sm tabular-nums">
                <thead className="bg-slate-100/80 text-slate-600 text-[11px] uppercase tracking-wider">
                  <tr>
                    <th className="py-1.5 px-2 border-b border-r border-slate-200/80 font-extrabold w-14">Ojo</th>
                    <th className="py-1.5 px-2 border-b border-r border-slate-200/80 font-extrabold">Esf.</th>
                    <th className="py-1.5 px-2 border-b border-r border-slate-200/80 font-extrabold">Cil.</th>
                    <th className="py-1.5 px-2 border-b border-r border-slate-200/80 font-extrabold">Eje</th>
                    <th className="py-1.5 px-2 border-b border-slate-200/80 font-extrabold">Adi.</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <th
                      scope="row"
                      className="py-2 px-2 border-b border-r border-slate-200/80 font-black text-teal-800 bg-teal-50/70"
                    >
                      OD
                    </th>
                    <td className="py-2 px-2 border-b border-r border-slate-100 font-bold text-slate-900">
                      {safeString(item?.esfera_od) || '—'}
                    </td>
                    <td className="py-2 px-2 border-b border-r border-slate-100 font-bold text-slate-900">
                      {safeString(item?.cilindro_od) || '—'}
                    </td>
                    <td className="py-2 px-2 border-b border-r border-slate-100 font-bold text-slate-900">
                      {safeString(item?.eje_od) || '—'}
                    </td>
                    <td className="py-2 px-2 border-b border-slate-100 font-bold text-slate-900">
                      {safeString(item?.adicion_od) || '—'}
                    </td>
                  </tr>
                  <tr>
                    <th
                      scope="row"
                      className="py-2 px-2 border-r border-slate-200/80 font-black text-sky-800 bg-sky-50/70"
                    >
                      OI
                    </th>
                    <td className="py-2 px-2 border-r border-slate-100 font-bold text-slate-900">
                      {safeString(item?.esfera_oi) || '—'}
                    </td>
                    <td className="py-2 px-2 border-r border-slate-100 font-bold text-slate-900">
                      {safeString(item?.cilindro_oi) || '—'}
                    </td>
                    <td className="py-2 px-2 border-r border-slate-100 font-bold text-slate-900">
                      {safeString(item?.eje_oi) || '—'}
                    </td>
                    <td className="py-2 px-2 font-bold text-slate-900">
                      {safeString(item?.adicion_oi) || '—'}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {diagnosticos.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {diagnosticos.map((d, i) => (
                <span
                  key={i}
                  className="bg-teal-50/90 text-teal-800 border border-teal-200/90 px-2.5 py-0.5 rounded-full text-[11px] font-bold tracking-tight"
                >
                  {d}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Panel Comercial / Pedido */}
        <div
          data-panel-pedido="true"
          className={`p-3.5 sm:p-4 rounded-xl border flex flex-col justify-between transition-colors ${
            tieneDeudaReal
              ? 'bg-rose-50/35 border-rose-200/90'
              : 'bg-slate-50/80 border-slate-200/80'
          }`}
        >
          <div>
            <div className="flex justify-between items-center gap-2 mb-2.5">
              <strong className="text-slate-900 text-sm font-black tracking-tight block">
                Último Detalle Comercial
              </strong>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${claseEstadoPedido}`}
              >
                {safeString(item?.estado) || 'Sin estado'}
              </span>
            </div>

            {tienePedido ? (
              <div className="space-y-2 text-xs text-slate-800">
                <div
                  data-detalle-pedido="true"
                  className="bg-white p-3 rounded-xl border border-slate-200/90 shadow-2xs space-y-1.5"
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      Armazón
                    </span>
                    <span className="font-bold text-slate-900 text-right">
                      {safeString(item?.codigo_armazon) === '2905'
                        ? 'Armazón del Paciente'
                        : safeString(item?.codigo_armazon) || 'No registrado'}
                    </span>
                  </div>

                  {(item?.tipo_lente || item?.material_lente) && (
                    <div className="flex items-baseline justify-between gap-2 pt-1 border-t border-slate-100">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                        Lente
                      </span>
                      <span className="font-bold text-slate-900 text-right">
                        {safeString(item?.tipo_lente) || 'Estándar'}{' '}
                        {safeString(item?.material_lente) ? `· ${safeString(item.material_lente)}` : ''}
                      </span>
                    </div>
                  )}

                  {safeString(item?.combo_nombre) && (
                    <div className="flex items-baseline justify-between gap-2 pt-1 border-t border-slate-100">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-teal-700">
                        Combo
                      </span>
                      <span className="font-bold text-teal-800 text-right">
                        {safeString(item.combo_nombre)}
                      </span>
                    </div>
                  )}

                  {tratamientosActivos.length > 0 && (
                    <div className="pt-1.5 border-t border-slate-100 flex flex-wrap gap-1">
                      {tratamientosActivos.map((trat) => (
                        <span
                          key={trat}
                          className="px-2 py-0.5 rounded-md bg-teal-50 text-teal-800 border border-teal-200/80 text-[10px] font-bold"
                        >
                          {trat}
                        </span>
                      ))}
                    </div>
                  )}

                  {item?.accesorio_id && (
                    <div className="pt-1 border-t border-slate-100">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-800 border border-indigo-200/80 text-[10px] font-bold">
                        Accesorio incluido
                      </span>
                    </div>
                  )}
                </div>

                {(() => {
                  const metodosSet = new Set();
                  const inicial = safeString(item?.forma_pago).trim();
                  if (inicial && inicial !== 'Ninguno') metodosSet.add(inicial);

                  const notaCompleta = safeString(item?.pago_nota);
                  const regexAbonos = /\+\s*\$?\s*[\d.]+\s+(Efectivo|Transferencia|Tarjeta)/gi;
                  let match;
                  while ((match = regexAbonos.exec(notaCompleta)) !== null) {
                    const metodoDetectado = match[1].charAt(0).toUpperCase() + match[1].slice(1).toLowerCase();
                    metodosSet.add(metodoDetectado);
                  }

                  if (
                    item?.comprobante_url &&
                    !Array.from(metodosSet).some(m => m.toLowerCase().includes('transferencia'))
                  ) {
                    metodosSet.add('Transferencia');
                  }

                  const metodosReales = Array.from(metodosSet);
                  if (metodosReales.length === 0) metodosReales.push('Efectivo');

                  return (
                    <div className="pt-0.5 text-[11px] flex items-center gap-1.5 flex-wrap text-slate-600">
                      <strong className="font-bold">Pago:</strong>
                      <div className="inline-flex items-center gap-1.5 flex-wrap">
                        {metodosReales.map((metodo, idx) => (
                          <span
                            key={idx}
                            className="inline-flex items-center font-bold text-slate-800 bg-white px-2 py-0.5 rounded-md border border-slate-200"
                          >
                            {metodo}
                          </span>
                        ))}

                        {item?.comprobante_url && (
                          <BotonComprobante
                            ruta={item.comprobante_url}
                            refId={safeString(item?.pedido_id) || claveItem}
                            className="font-bold text-teal-800 bg-teal-50 hover:bg-teal-100 px-2.5 py-1 min-h-8 inline-flex items-center rounded-lg border border-teal-200 shadow-2xs cursor-pointer transition-colors"
                          >
                            Ver Comprobante
                          </BotonComprobante>
                        )}
                      </div>
                    </div>
                  );
                })()}

                {item?.notas && (
                  <p className="text-[11px] text-slate-500 italic">
                    Nota: {safeString(item.notas)}
                  </p>
                )}
              </div>
            ) : (
              <div className="bg-white/70 border border-dashed border-slate-200 rounded-xl px-3.5 py-4 text-slate-500 text-xs font-medium">
                Sin orden comercial registrada en esta consulta.
              </div>
            )}
          </div>

          <div className="mt-3 pt-3 border-t border-slate-200/80 flex justify-between items-end gap-2 flex-wrap">
            <div>
              {tienePedido ? (
                <>
                  <span
                    className={`block text-[10px] uppercase font-black tracking-wider mb-0.5 ${
                      tieneDeudaReal ? 'text-rose-700' : 'text-slate-500'
                    }`}
                  >
                    {esAnulado
                      ? 'Venta Anulada'
                      : tieneDeudaReal
                      ? 'Total con Saldo Pendiente'
                      : 'Total Venta'}
                  </span>
                  <div className="flex items-baseline gap-2 flex-wrap tabular-nums">
                    <span
                      className={`text-base sm:text-xl font-black ${
                        esAnulado
                          ? 'line-through text-slate-400'
                          : tieneDeudaReal
                          ? 'text-rose-700'
                          : 'text-slate-900'
                      }`}
                    >
                      ${vFinal.toFixed(2)}
                    </span>
                    {!esAnulado && desc > 0 && (
                      <span className="text-xs text-emerald-700 font-bold">(-{desc}%)</span>
                    )}
                    {tieneDeudaReal && (
                      <span className="text-xs font-extrabold text-rose-800 bg-rose-100/80 px-2 py-0.5 rounded-md border border-rose-200">
                        Resta: ${saldoPendiente.toFixed(2)}
                      </span>
                    )}
                  </div>
                </>
              ) : (
                <span className="text-xs text-slate-400 font-medium">Lista para cotizar o facturar</span>
              )}
            </div>

            <div className="flex items-center gap-1.5 flex-wrap justify-end">
              {esAnulado ? (
                <>
                  <button
                    type="button"
                    onClick={() => abrirPedido(item)}
                    className="text-xs px-2.5 py-1.5 rounded-xl font-bold transition-colors shadow-2xs bg-white text-slate-700 hover:bg-slate-100 border border-slate-200"
                    title="Ver los datos del pedido anulado"
                  >
                    Ver Anulado
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const abrir = () => abrirPedido(item);
                      if (typeof confirmarAccion === 'function') {
                        confirmarAccion(
                          'Esta venta está anulada. ¿Deseas abrirla para editarla y reactivarla?',
                          abrir
                        );
                      } else {
                        abrir();
                      }
                    }}
                    className="text-xs px-2.5 py-1.5 rounded-xl font-bold transition-colors shadow-2xs bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200"
                    title="Editar pedido anulado"
                  >
                    Editar
                  </button>
                  <button
                    type="button"
                    onClick={() => prepararNuevaVenta(item)}
                    className="text-xs px-3 py-1.5 rounded-xl font-bold transition-colors shadow-2xs bg-teal-700 hover:bg-teal-800 text-white inline-flex items-center gap-1.5"
                    title="Crear una nueva venta para este paciente"
                  >
                    <IconoPedidos className="w-3.5 h-3.5" />
                    <span>Nueva Venta</span>
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => abrirPedido(item)}
                    className={`text-xs px-3.5 py-1.5 rounded-xl font-bold transition-colors shadow-2xs inline-flex items-center gap-1.5 ${
                      !tienePedido
                        ? 'bg-teal-700 hover:bg-teal-800 text-white'
                        : tieneDeudaReal
                        ? 'bg-rose-600 hover:bg-rose-700 text-white'
                        : 'bg-white text-slate-800 hover:bg-slate-100 border border-slate-200'
                    }`}
                  >
                    {tienePedido ? (
                      <>
                        <IconoPedidos className="w-3.5 h-3.5" />
                        <span>{tieneDeudaReal ? 'Cobrar / Ver Venta' : 'Ver Venta'}</span>
                      </>
                    ) : (
                      <>
                        <IconoMas className="w-3.5 h-3.5" />
                        <span>Crear Venta</span>
                      </>
                    )}
                  </button>
                  {tieneDeudaReal && (
                    <button
                      type="button"
                      onClick={() => prepararNuevaVenta(item)}
                      className="text-xs px-3 py-1.5 rounded-xl font-bold transition-colors shadow-2xs bg-teal-700 hover:bg-teal-800 text-white inline-flex items-center gap-1.5"
                      title="Crear otra venta adicional para este paciente con saldo pendiente"
                    >
                      <IconoMas className="w-3.5 h-3.5" />
                      <span>Nueva Venta</span>
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default memo(TarjetaPaciente);

