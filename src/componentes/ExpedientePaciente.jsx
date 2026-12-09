import { Fragment, useMemo, useState } from 'react';
import { safeString, safeNum, calcularEdad } from '../utilidades.js';
import { resumenConsulta } from '../historial.js';
import ListaVersiones from './ListaVersiones.jsx';
import { listarRevisionesConsulta } from '../repositorio/revisiones.js';

const SIN_VERSIONES = { id: null, cargando: false, error: '', lista: [] };

const tieneIdDeServidor = (reg) => {
  const id = safeString(reg?.id).trim().replace(/^remote:/, '');
  return Boolean(id) && !id.startsWith('temp_');
};

const PESTANAS_EXPEDIENTE = [
  { id: 'examen', label: 'Último examen' },
  { id: 'datos', label: 'Datos generales' },
  { id: 'compras', label: 'Compras' },
  { id: 'documentos', label: 'Documentos' },
  { id: 'pruebas', label: 'Pruebas digitales' },
  { id: 'seguimiento', label: 'Seguimiento' },
  { id: 'monedero', label: 'Monedero' },
];

export default function ExpedientePaciente({
  expediente,
  claveExpediente,
  aliasVisibles,
  cargando,
  registros = [],
  filasExpandidas = {},
  onToggleAlias,
  onToggleExpandir,
  onEliminarRegistro,
  onNuevaConsulta,
  onCargarParaEditar,
  onRecuperarVersion,
  confirmarAccion,
  onAbrirPedido,
  onVolver,
  onNuevaVentaPaciente,
  onAgendarCitaPaciente,
}) {
  const [pestanaActiva, setPestanaActiva] = useState('examen');

  const registrosUnicos = useMemo(() => {
    const mapa = new Map();

    for (const reg of registros) {
      if (!reg) continue;
      const fecha = safeString(reg.fecha).trim();
      const esfOD = safeString(reg.esfera_od).trim();
      const cilOD = safeString(reg.cilindro_od).trim();

      const idLimpio = safeString(reg.id).trim().replace(/^remote:/, '');
      const claveFirma =
        idLimpio && !idLimpio.startsWith('temp_')
          ? idLimpio
          : `${fecha}_${esfOD}_${cilOD}`;

      if (mapa.has(claveFirma)) {
        const actual = mapa.get(claveFirma);
        mapa.set(claveFirma, { ...actual, ...reg });
      } else {
        let duplicadoPorFecha = false;
        for (const [k, v] of mapa.entries()) {
          if (safeString(v.fecha).trim() === fecha && fecha !== '') {
            mapa.set(k, { ...v, ...reg });
            duplicadoPorFecha = true;
            break;
          }
        }
        if (!duplicadoPorFecha) {
          mapa.set(claveFirma, reg);
        }
      }
    }

    return Array.from(mapa.values()).sort((a, b) =>
      safeString(b?.fecha).localeCompare(safeString(a?.fecha))
    );
  }, [registros]);

  const comprasReales = useMemo(() => {
    return registrosUnicos.filter((r) => {
      const tienePedidoId = Boolean(safeString(r.pedido_id).trim() || safeString(r.saleId).trim());
      const tieneMontoVenta = safeNum(r.venta) > 0;
      const estado = safeString(r.estado).trim().toLowerCase();
      const tieneEstadoValido = estado !== '' && estado !== 'ninguno';

      return (tienePedidoId || tieneMontoVenta) && tieneEstadoValido;
    });
  }, [registrosUnicos]);

  const datosFaltantes = useMemo(() => {
    const faltan = [];
    if (!safeString(expediente?.telefono).trim()) faltan.push('teléfono');
    if (!safeString(expediente?.correo).trim()) faltan.push('correo');
    if (!safeString(expediente?.fecha_nacimiento).trim()) faltan.push('fecha de nacimiento');
    return faltan;
  }, [expediente]);

  const [versiones, setVersiones] = useState(SIN_VERSIONES);

  const verVersiones = async (reg) => {
    const id = safeString(reg?.id).trim().replace(/^remote:/, '');
    if (!id || id.startsWith('temp_')) return;

    if (versiones.id === id && !versiones.cargando && !versiones.error) {
      setVersiones(SIN_VERSIONES);
      return;
    }

    setVersiones({ id, cargando: true, error: '', lista: [] });
    try {
      const lista = await listarRevisionesConsulta(id);
      setVersiones({ id, cargando: false, error: '', lista });
    } catch (error) {
      console.warn('[expediente] no se pudo leer el historial de versiones:', error?.message || error);
      setVersiones({
        id,
        cargando: false,
        error: 'No se pudo cargar el historial de versiones. Inténtalo de nuevo.',
        lista: [],
      });
    }
  };

  const recuperarVersion = (revision) => {
    if (typeof onRecuperarVersion !== 'function') return;
    const aviso =
      `Se abrirá una consulta NUEVA con los datos de la versión ${revision?.version}.` +
      '\n\nLa consulta actual y su historial no se tocan, y la venta no se duplica.';
    if (typeof confirmarAccion === 'function') {
      confirmarAccion(aviso, async () => {
        onRecuperarVersion(expediente, revision);
      });
    } else {
      onRecuperarVersion(expediente, revision);
    }
  };

  const abrirWhatsAppPaciente = () => {
    const limpio = safeString(expediente?.telefono).replace(/\D/g, '');
    if (!limpio) return;
    const tel = limpio.startsWith('0') ? `593${limpio.slice(1)}` : limpio;
    const msg = `Hola ${safeString(expediente?.nombre)}, te saludamos de VER+ ÓPTICA.`;
    window.open(`https://wa.me/${tel}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
  };

  const primerReg = registrosUnicos[0] || {};
  const medioCaptacion = safeString(expediente?.medio_captacion || primerReg?.medio_captacion || expediente?.alias).trim();
  const referidoPor = safeString(expediente?.referido_por || primerReg?.referido_por).trim();
  const tutorNombre = safeString(expediente?.tutor_nombre || primerReg?.tutor_nombre).trim();
  const tutorParentesco = safeString(expediente?.tutor_parentesco || primerReg?.tutor_parentesco).trim();
  const tutorTelefono = safeString(expediente?.tutor_telefono || primerReg?.tutor_telefono).trim();
  const edadPaciente = Number(calcularEdad(expediente?.fecha_nacimiento));
  const esMenorExpediente = Boolean(expediente?.es_menor || (!Number.isNaN(edadPaciente) && edadPaciente < 18));

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
      <div className="bg-slate-50 p-4 sm:p-6 border-b border-slate-200 space-y-4">
        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-xl sm:text-2xl font-black text-slate-900 uppercase tracking-wide">
                {safeString(expediente?.nombre)}
              </h2>
              {esMenorExpediente && (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-100 text-indigo-900 border border-indigo-200">
                  Menor de edad
                </span>
              )}
              {safeString(expediente?.alias) && (
                <button
                  type="button"
                  onClick={() => onToggleAlias(claveExpediente)}
                  className={`flex items-center gap-1.5 px-3 py-0.5 rounded-full text-xs font-bold transition-all border ${
                    aliasVisibles?.[claveExpediente]
                      ? 'bg-teal-100 text-teal-900 border-teal-300'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  🏷️ {aliasVisibles?.[claveExpediente] ? safeString(expediente.alias) : 'Ver Alias'}
                </button>
              )}
            </div>

            <p className="text-slate-600 font-semibold flex flex-wrap gap-3 sm:gap-4 mt-1.5 text-xs sm:text-sm">
              <span>🆔 {safeString(expediente?.cedula)}</span>
              <span>🎂 {calcularEdad(expediente?.fecha_nacimiento)} años</span>
              <span>📱 {safeString(expediente?.telefono) || 'Sin teléfono'}</span>
              {safeString(expediente?.correo) && <span>✉️ {safeString(expediente.correo)}</span>}
              {tutorNombre && (
                <span className="text-indigo-800">
                  👨‍👩‍👧 Tutor: {tutorNombre}
                  {tutorParentesco ? ` (${tutorParentesco})` : ''}
                  {tutorTelefono ? ` • ${tutorTelefono}` : ''}
                </span>
              )}
            </p>
          </div>

          <div className="flex flex-wrap gap-2 w-full lg:w-auto">
            <button
              type="button"
              onClick={() => {
                if (typeof onNuevaConsulta === 'function') {
                  onNuevaConsulta(expediente);
                } else {
                  onCargarParaEditar(expediente);
                }
              }}
              className="bg-teal-700 hover:bg-teal-800 text-white px-3.5 py-2 rounded-xl font-bold text-xs shadow-2xs transition-colors"
            >
              🩺 Nuevo examen
            </button>

            {typeof onNuevaVentaPaciente === 'function' && (
              <button
                type="button"
                onClick={() => onNuevaVentaPaciente(expediente)}
                className="bg-slate-900 hover:bg-slate-800 text-white px-3.5 py-2 rounded-xl font-bold text-xs shadow-2xs transition-colors"
              >
                🛍️ Nueva venta
              </button>
            )}

            {typeof onAgendarCitaPaciente === 'function' && (
              <button
                type="button"
                onClick={() => onAgendarCitaPaciente(expediente)}
                className="bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 px-3.5 py-2 rounded-xl font-bold text-xs transition-colors"
              >
                📅 Agendar cita
              </button>
            )}

            {safeString(expediente?.telefono) && (
              <button
                type="button"
                onClick={abrirWhatsAppPaciente}
                className="bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 rounded-xl font-bold text-xs transition-colors"
              >
                📲 WhatsApp
              </button>
            )}

            <button
              type="button"
              onClick={onVolver}
              className="bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 px-3.5 py-2 rounded-xl font-bold text-xs transition-colors"
            >
              ← Volver
            </button>
          </div>
        </div>

        {datosFaltantes.length > 0 && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-2.5 flex flex-wrap justify-between items-center gap-2 text-xs">
            <span className="font-bold text-amber-950">
              ⚠️ Faltan datos del expediente: {datosFaltantes.join(', ')}.
            </span>
            <button
              type="button"
              onClick={() => onCargarParaEditar && onCargarParaEditar(expediente)}
              className="px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold"
            >
              Completar
            </button>
          </div>
        )}

        <div className="flex flex-wrap gap-1.5 pt-1">
          {PESTANAS_EXPEDIENTE.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPestanaActiva(p.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                pestanaActiva === p.id
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {p.label}
              {p.id === 'compras' && comprasReales.length > 0 ? ` (${comprasReales.length})` : ''}
            </button>
          ))}
        </div>
      </div>

      {cargando ? (
        <div className="p-16 text-center text-teal-700 font-bold text-base sm:text-lg animate-pulse">
          Cargando visitas anteriores...
        </div>
      ) : (
        <div className="p-4 sm:p-6 space-y-6">
          {pestanaActiva === 'datos' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs sm:text-sm">
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2">
                <h3 className="font-black text-slate-900">Identificación, Contacto y Captación</h3>
                <p><strong>Nombre completo:</strong> {safeString(expediente?.nombre)}</p>
                <p><strong>Cédula / ID:</strong> {safeString(expediente?.cedula)}</p>
                <p>
                  <strong>Fecha de nacimiento:</strong> {safeString(expediente?.fecha_nacimiento) || 'No registrada'} ({calcularEdad(expediente?.fecha_nacimiento)} años)
                </p>
                <p><strong>Teléfono / WhatsApp:</strong> {safeString(expediente?.telefono) || 'No registrado'}</p>
                <p><strong>Correo electrónico:</strong> {safeString(expediente?.correo) || 'No registrado'}</p>
                <p><strong>Medio de captación:</strong> {medioCaptacion || '—'}</p>
                {referidoPor && <p><strong>Recomendado por:</strong> {referidoPor}</p>}
                {tutorNombre && (
                  <p className="pt-1 border-t border-slate-200 text-indigo-950">
                    <strong>Persona responsable / Tutor:</strong> {tutorNombre}
                    {tutorParentesco ? ` (${tutorParentesco})` : ''}
                    {tutorTelefono ? ` • Tel: ${tutorTelefono}` : ''}
                  </p>
                )}
              </div>
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2">
                <h3 className="font-black text-slate-900">Antecedentes y Notas</h3>
                <p>{safeString(expediente?.antecedentes) || 'Sin antecedentes médicos registrados.'}</p>
                <p className="text-slate-600 pt-2 border-t border-slate-200">
                  {safeString(expediente?.notas_clinicas) || 'Sin notas clínicas adicionales.'}
                </p>
              </div>
            </div>
          )}

          {pestanaActiva === 'documentos' && (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-6 text-center space-y-2 text-xs sm:text-sm">
              <p className="font-bold text-slate-800">Certificados optométricos, recetas y órdenes de laboratorio</p>
              <p className="text-slate-500">
                Desde cada consulta en la pestaña «Último examen» o desde cada venta en «Compras» puedes imprimir o generar la receta y el recibo oficial.
              </p>
            </div>
          )}

          {pestanaActiva === 'pruebas' && (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-6 text-center space-y-2 text-xs sm:text-sm">
              <p className="font-bold text-slate-800">Pruebas digitales y optotipos aplicados</p>
              <p className="text-slate-500">
                Incluye resultados de agudeza visual, Ishihara, rejilla de Amsler y pruebas binoculares registradas en cada consulta.
              </p>
            </div>
          )}

          {pestanaActiva === 'seguimiento' && (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-6 space-y-2 text-xs sm:text-sm">
              <p className="font-bold text-slate-800">Control y recordatorio anual</p>
              <p className="text-slate-600">
                Última visita registrada: <strong>{safeString(registrosUnicos[0]?.fecha) || 'Sin visitas'}</strong>. Se recomienda control visual cada 12 meses.
              </p>
            </div>
          )}

          {pestanaActiva === 'monedero' && (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-6 flex justify-between items-center text-xs sm:text-sm">
              <div>
                <p className="font-bold text-slate-800">Saldo a favor / Monedero del paciente</p>
                <p className="text-slate-500">Créditos disponibles para futuras compras o abonos.</p>
              </div>
              <span className="text-xl font-black text-emerald-700">$0.00</span>
            </div>
          )}

          {(pestanaActiva === 'examen' || pestanaActiva === 'datos') && safeString(expediente?.antecedentes) && (
            <div className="bg-red-50 border border-red-200 p-4 rounded-xl">
              <h3 className="font-bold text-red-900 text-xs sm:text-sm uppercase mb-1">⚠️ Antecedentes Médicos / Personales:</h3>
              <p className="text-red-950 text-xs sm:text-sm leading-relaxed">{safeString(expediente.antecedentes)}</p>
            </div>
          )}

          {pestanaActiva === 'examen' && (
            <div>
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end border-b-2 border-blue-200 pb-2 mb-4 gap-1">
                <h3 className="text-base sm:text-lg font-bold text-blue-900">📈 Evolución de Optometría y Refracción</h3>
                <span className="text-xs text-blue-700 font-medium">Clic en ➕ para ver Lensometría, AutoRef y Queratometría</span>
              </div>
              <div className="overflow-x-auto shadow-sm border border-gray-300 rounded-xl">
                <table className="w-full text-center text-xs bg-white min-w-[980px]">
                  <thead>
                    <tr>
                      <th className="p-2 border-r border-b bg-gray-100 text-gray-700 w-10" rowSpan="2"></th>
                      <th className="p-2 border-r-2 border-b border-gray-300 bg-gray-100 text-gray-800 font-extrabold align-bottom whitespace-nowrap" rowSpan="2">
                        Fecha / Hora
                      </th>

                      <th className="py-2 px-3 border-r-2 border-b-2 border-indigo-300 bg-indigo-100 text-indigo-950 font-black tracking-wider uppercase text-xs" colSpan="8">
                        👁️ Ojo Derecho (OD)
                      </th>

                      <th className="py-2 px-3 border-r border-b-2 border-emerald-300 bg-emerald-100 text-emerald-950 font-black tracking-wider uppercase text-xs" colSpan="8">
                        👁️ Ojo Izquierdo (OI)
                      </th>

                      <th className="p-2 border-l border-b bg-red-50 text-red-800" rowSpan="2">Acción</th>
                    </tr>

                    <tr className="text-gray-700 text-[11px]">
                      <th className="p-1 border-r border-b bg-indigo-50/70 font-bold">Esf.</th>
                      <th className="p-1 border-r border-b bg-indigo-50/70 font-bold">Cil.</th>
                      <th className="p-1 border-r border-b bg-indigo-50/70 font-bold">Eje</th>
                      <th className="p-1 border-r border-b bg-indigo-50/70 font-bold">Adi.</th>
                      <th className="p-1 border-r border-b bg-indigo-100/50 text-indigo-900 font-black">DNP</th>
                      <th className="p-1 border-r border-b bg-indigo-100/50 text-indigo-900 font-black">Alt.</th>
                      <th className="p-1 border-r border-b bg-indigo-50 text-indigo-800 font-bold">AV.CL</th>
                      <th className="p-1 border-r-2 border-b border-indigo-300 bg-indigo-100 text-indigo-950 font-black">AV.CC</th>

                      <th className="p-1 border-r border-b bg-emerald-50/70 font-bold">Esf.</th>
                      <th className="p-1 border-r border-b bg-emerald-50/70 font-bold">Cil.</th>
                      <th className="p-1 border-r border-b bg-emerald-50/70 font-bold">Eje</th>
                      <th className="p-1 border-r border-b bg-emerald-50/70 font-bold">Adi.</th>
                      <th className="p-1 border-r border-b bg-emerald-100/50 text-emerald-900 font-black">DNP</th>
                      <th className="p-1 border-r border-b bg-emerald-100/50 text-emerald-900 font-black">Alt.</th>
                      <th className="p-1 border-r border-b bg-emerald-50 text-emerald-800 font-bold">AV.CL</th>
                      <th className="p-1 border-r border-b bg-emerald-100 text-emerald-950 font-black">AV.CC</th>
                    </tr>
                  </thead>

                  <tbody>
                    {registrosUnicos.map((reg) => {
                      const regId = String(reg.id || reg.fecha).replace(/^remote:/, '');
                      return (
                        <Fragment key={regId}>
                          <tr className={`border-b hover:bg-gray-50/80 transition-colors ${filasExpandidas[regId] ? 'bg-indigo-50/20' : ''}`}>
                            <td className="p-2 border-r text-center">
                              <button
                                type="button"
                                onClick={() => onToggleExpandir(regId)}
                                className={`w-6 h-6 flex items-center justify-center rounded-full font-bold transition-all shadow-sm ${
                                  filasExpandidas[regId] ? 'bg-indigo-600 text-white' : 'bg-indigo-100 text-indigo-800 hover:bg-indigo-200'
                                }`}
                              >
                                {filasExpandidas[regId] ? '−' : '＋'}
                              </button>
                            </td>
                            <td className="p-2 border-r-2 border-gray-300 font-bold text-gray-800 whitespace-nowrap bg-gray-50/40 text-[11px]">
                              {safeString(reg.fecha)}
                            </td>

                            <td className="p-2 border-r font-semibold text-gray-900">{safeString(reg.esfera_od) || '—'}</td>
                            <td className="p-2 border-r font-semibold text-gray-900">{safeString(reg.cilindro_od) || '—'}</td>
                            <td className="p-2 border-r font-semibold text-gray-900">{safeString(reg.eje_od) || '—'}</td>
                            <td className="p-2 border-r font-semibold text-gray-900">{safeString(reg.adicion_od) || '—'}</td>
                            <td className="p-2 border-r font-semibold text-indigo-950 bg-indigo-50/40">{safeString(reg.dnp_od) || '—'}</td>
                            <td className="p-2 border-r font-semibold text-indigo-950 bg-indigo-50/40">{safeString(reg.altura_od) || '—'}</td>
                            <td className="p-2 border-r font-bold text-indigo-900 bg-indigo-50/20">{safeString(reg.avcl_od) || '—'}</td>
                            <td className="p-2 border-r-2 border-indigo-300 font-black text-indigo-950 bg-indigo-100/60">
                              {safeString(reg.avcc_od) || '—'}
                            </td>

                            <td className="p-2 border-r font-semibold text-gray-900">{safeString(reg.esfera_oi) || '—'}</td>
                            <td className="p-2 border-r font-semibold text-gray-900">{safeString(reg.cilindro_oi) || '—'}</td>
                            <td className="p-2 border-r font-semibold text-gray-900">{safeString(reg.eje_oi) || '—'}</td>
                            <td className="p-2 border-r font-semibold text-gray-900">{safeString(reg.adicion_oi) || '—'}</td>
                            <td className="p-2 border-r font-semibold text-emerald-950 bg-emerald-50/40">{safeString(reg.dnp_oi) || '—'}</td>
                            <td className="p-2 border-r font-semibold text-emerald-950 bg-emerald-50/40">{safeString(reg.altura_oi) || '—'}</td>
                            <td className="p-2 border-r font-bold text-emerald-900 bg-emerald-50/20">{safeString(reg.avcl_oi) || '—'}</td>
                            <td className="p-2 border-r font-black text-emerald-950 bg-emerald-100/60">
                              {safeString(reg.avcc_oi) || '—'}
                            </td>

                            <td className="p-2 border-l text-center bg-red-50/20">
                              <div className="flex items-center justify-center gap-1">
                                {tieneIdDeServidor(reg) && (
                                  <button
                                    type="button"
                                    onClick={() => verVersiones(reg)}
                                    className="text-xs bg-amber-100 text-amber-800 hover:bg-amber-200 p-1.5 rounded font-bold transition-colors shadow-sm"
                                    title="Ver versiones anteriores de esta consulta"
                                  >
                                    🕘
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => onEliminarRegistro(reg)}
                                  className="text-xs bg-red-100 text-red-700 hover:bg-red-200 p-1.5 rounded font-bold transition-colors shadow-sm"
                                  title="Eliminar esta consulta clínica puntual"
                                >
                                  🗑️
                                </button>
                              </div>
                            </td>
                          </tr>

                          {versiones.id === regId && (
                            <tr className="bg-amber-50/40 border-b">
                              <td colSpan="19" className="p-3 sm:p-4 text-left">
                                <section aria-label="Versiones anteriores de la consulta">
                                  <h4 className="text-xs font-black text-gray-700 uppercase tracking-wide">
                                    Versiones anteriores
                                  </h4>
                                  <p className="text-[11px] text-gray-500 mb-2">
                                    Cada guardado previo queda conservado en el servidor. La versión más reciente aparece primero.
                                  </p>

                                  {versiones.cargando && <p className="text-xs text-gray-500">Cargando versiones…</p>}
                                  {versiones.error && (
                                    <p role="alert" className="text-xs text-red-700">
                                      {versiones.error}
                                    </p>
                                  )}
                                  {!versiones.cargando && !versiones.error && versiones.lista.length === 0 && (
                                    <p className="text-xs text-gray-500">Todavía no hay versiones anteriores de esta ficha.</p>
                                  )}

                                  <ListaVersiones lista={versiones.lista} onUsar={recuperarVersion} />
                                </section>
                              </td>
                            </tr>
                          )}

                          {filasExpandidas[regId] && (
                            <tr className="bg-slate-50 border-b shadow-inner">
                              <td colSpan="19" className="p-3 sm:p-4">
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 text-xs text-left">
                                  <div className="bg-white p-3 rounded-lg border border-gray-200 shadow-sm">
                                    <h4 className="font-bold text-teal-900 border-b border-gray-100 pb-1 mb-2">👓 Lensometría Anterior</h4>
                                    <p className="mb-1">
                                      <strong className="text-gray-600">OD:</strong>{' '}
                                      <span className="text-gray-900 font-semibold">
                                        {safeString(reg.lenso_esf_od) || '-'} | {safeString(reg.lenso_cil_od) || '-'} | {safeString(reg.lenso_eje_od) || '-'}
                                      </span>
                                    </p>
                                    <p>
                                      <strong className="text-gray-600">OI:</strong>{' '}
                                      <span className="text-gray-900 font-semibold">
                                        {safeString(reg.lenso_esf_oi) || '-'} | {safeString(reg.lenso_cil_oi) || '-'} | {safeString(reg.lenso_eje_oi) || '-'}
                                      </span>
                                    </p>
                                  </div>

                                  <div className="bg-white p-3 rounded-lg border border-gray-200 shadow-sm">
                                    <h4 className="font-bold text-blue-900 border-b border-gray-100 pb-1 mb-2">🤖 Autorrefractómetro</h4>
                                    <p className="mb-1">
                                      <strong className="text-gray-600">OD:</strong>{' '}
                                      <span className="text-gray-900 font-semibold">
                                        {safeString(reg.auto_esf_od) || '-'} | {safeString(reg.auto_cil_od) || '-'} | {safeString(reg.auto_eje_od) || '-'}
                                      </span>
                                    </p>
                                    <p>
                                      <strong className="text-gray-600">OI:</strong>{' '}
                                      <span className="text-gray-900 font-semibold">
                                        {safeString(reg.auto_esf_oi) || '-'} | {safeString(reg.auto_cil_oi) || '-'} | {safeString(reg.auto_eje_oi) || '-'}
                                      </span>
                                    </p>
                                  </div>

                                  <div className="bg-white p-3 rounded-lg border border-gray-200 shadow-sm">
                                    <h4 className="font-bold text-indigo-900 border-b border-gray-100 pb-1 mb-2">👁 Queratometría</h4>
                                    <p className="mb-1">
                                      <strong className="text-gray-600">OD:</strong>{' '}
                                      <span className="text-gray-900 font-semibold">
                                        K1: {safeString(reg.k1_d_od) || '-'} | K2: {safeString(reg.k2_d_od) || '-'}
                                      </span>
                                    </p>
                                    <p>
                                      <strong className="text-gray-600">OI:</strong>{' '}
                                      <span className="text-gray-900 font-semibold">
                                        K1: {safeString(reg.k1_d_oi) || '-'} | K2: {safeString(reg.k2_d_oi) || '-'}
                                      </span>
                                    </p>
                                  </div>

                                  <div className="bg-white p-3 rounded-lg border border-gray-200 shadow-sm">
                                    <h4 className="font-bold text-amber-900 border-b border-gray-100 pb-1 mb-2">📝 Notas Clínicas</h4>
                                    <p className="text-gray-800 italic leading-relaxed">
                                      {safeString(reg.notas_clinicas) || 'Sin notas registradas en esta visita.'}
                                    </p>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {(pestanaActiva === 'examen' || pestanaActiva === 'compras') && (
            <div>
              <div className="flex justify-between items-end border-b-2 border-amber-200 pb-2 mb-4">
                <h3 className="text-base sm:text-lg font-bold text-amber-900">🛒 Historial de Pedidos y Compras</h3>
              </div>
              <div className="overflow-x-auto shadow-sm border border-gray-200 rounded-lg">
                <table className="w-full text-left text-xs bg-white min-w-[620px]">
                  <thead className="bg-amber-50 text-amber-900 border-b">
                    <tr>
                      <th className="p-2 border-r">Fecha</th>
                      <th className="p-2 border-r">Armazón</th>
                      <th className="p-2 border-r">Lente / Tratamientos</th>
                      <th className="p-2 border-r text-center">Costo Final</th>
                      <th className="p-2 border-r text-center">Saldo Pendiente</th>
                      <th className="p-2 border-r text-center">Estado</th>
                      <th className="p-2 text-center">Gestión</th>
                    </tr>
                  </thead>
                  <tbody>
                    {comprasReales.length > 0 ? (
                      comprasReales.map((reg) => {
                        const { total: vFinal, saldo } = resumenConsulta(reg);
                        const esAnulado = safeString(reg.estado).trim().toLowerCase() === 'anulado';
                        const rowKey = 'venta-' + String(reg.id || reg.pedido_id || reg.fecha);
                        return (
                          <tr key={rowKey} className="border-b hover:bg-gray-50 transition-colors">
                            <td className="p-2 border-r font-bold text-gray-700">{safeString(reg.fecha)}</td>
                            <td className="p-2 border-r font-medium">
                              {safeString(reg.codigo_armazon) === '2905' ? 'Del Paciente' : safeString(reg.codigo_armazon) || '-'}
                            </td>
                            <td className="p-2 border-r text-[11px] text-gray-700">
                              <span className="font-bold text-gray-900">{safeString(reg.tipo_lente) || '-'}</span>
                              <br />
                              {reg.tratam_ar === 'SI' && ' +AR'}
                              {reg.tratam_ar_azul === 'SI' && ' +AR Azul'}
                              {reg.tratam_azul === 'SI' && ' +Filtro Azul'}
                              {reg.tratam_foto === 'SI' && ' +Foto'}
                            </td>
                            <td className="p-2 border-r text-center font-bold text-gray-900">
                              {esAnulado ? (
                                <span className="line-through text-gray-500">${safeNum(reg.venta).toFixed(2)}</span>
                              ) : (
                                `$${vFinal.toFixed(2)}`
                              )}
                            </td>
                            <td
                              className={`p-2 border-r text-center font-black ${
                                esAnulado ? 'text-gray-500' : saldo > 0 ? 'text-red-600' : 'text-emerald-700'
                              }`}
                            >
                              ${esAnulado ? '0.00' : Math.max(0, saldo).toFixed(2)}
                            </td>
                            <td className="p-2 border-r text-center">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  reg.estado === 'Entregado'
                                    ? 'bg-green-100 text-green-900'
                                    : reg.estado === 'Listo para Entrega'
                                    ? 'bg-blue-100 text-blue-900'
                                    : esAnulado
                                    ? 'bg-red-100 text-red-900'
                                    : 'bg-yellow-100 text-yellow-900'
                                }`}
                              >
                                {safeString(reg.estado)}
                              </span>
                            </td>
                            <td className="p-2 text-center">
                              <button
                                type="button"
                                onClick={() => onAbrirPedido(reg)}
                                className="bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200 px-3 py-1 rounded-md font-bold transition-colors"
                              >
                                Ver / Cobrar
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td colSpan="7" className="p-6 text-center text-gray-500 font-medium">
                          Sin compras registradas.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}