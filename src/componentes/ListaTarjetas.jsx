import { memo, useState, useMemo } from 'react';
import { safeString, calcularEdad } from '../utilidades.js';
import TarjetaPaciente from './TarjetaPaciente.jsx';

const tieneHistoriaClinicaIncompleta = (item) => {
  if (!item) return false;
  const sinRefraccion =
    !safeString(item?.esfera_od).trim() &&
    !safeString(item?.cilindro_od).trim() &&
    !safeString(item?.esfera_oi).trim() &&
    !safeString(item?.cilindro_oi).trim();
  const sinDatosBasicos =
    !safeString(item?.telefono).trim() ||
    !safeString(item?.fecha_nacimiento).trim();
  const marcadoPendiente = safeString(item?.notas_clinicas).toUpperCase().includes('PENDIENTE');
  return sinRefraccion || sinDatosBasicos || marcadoPendiente;
};

function ListaTarjetas({
  busquedaTexto,
  setBusquedaTexto,
  hayTermino,
  pacientesAgrupados = [],
  pacientesDesactivados = [],
  filasPorMostrar,
  visibles,
  setVisibles,
  incremento,
  buscando,
  aliasVisibles,
  toggleAlias,
  abrirExpedienteCompleto,
  cargarParaEditarClinico,
  iniciarNuevaConsulta,
  abrirPedido,
  enviarWhatsApp,
  manejarBorradoCompleto,
  crearNuevoPaciente,
  confirmarAccion,
  esAdmin = false,
}) {
  const [filtroEdad, setFiltroEdad] = useState('todos');

  const pacientesIncompletos = useMemo(
    () => pacientesAgrupados.filter((item) => tieneHistoriaClinicaIncompleta(item)),
    [pacientesAgrupados]
  );

  const basePorGrupo = useMemo(() => {
    if (filtroEdad === 'desactivados') return pacientesDesactivados;
    if (filtroEdad === 'incompletos') return pacientesIncompletos;
    if (filtroEdad === 'todos') return pacientesAgrupados;
    return pacientesAgrupados.filter((item) => {
      const edadNum = Number(calcularEdad(item?.fecha_nacimiento));
      if (Number.isNaN(edadNum)) return filtroEdad === 'adultos';
      return filtroEdad === 'menores' ? edadNum < 18 : edadNum >= 18;
    });
  }, [pacientesAgrupados, pacientesDesactivados, pacientesIncompletos, filtroEdad]);

  const limiteActual = visibles || filasPorMostrar || 50;
  const filasFiltradasPorGrupo = useMemo(
    () => basePorGrupo.slice(0, limiteActual),
    [basePorGrupo, limiteActual]
  );

  return (
    <div className="bg-white rounded-2xl shadow-sm p-4 sm:p-6 border border-slate-200">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 sm:gap-4 mb-5">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="text-xl sm:text-2xl font-black text-slate-900">Directorio e Historial de Pacientes</h2>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-slate-100 text-slate-700 border border-slate-200">
              {basePorGrupo.length} paciente(s)
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 font-medium mt-0.5">
            Búsqueda rápida. Muestra la última visita y expediente de cada paciente.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (typeof crearNuevoPaciente === 'function') {
              crearNuevoPaciente(busquedaTexto.trim());
            }
          }}
          className="w-full sm:w-auto bg-teal-700 hover:bg-teal-800 text-white px-5 py-2.5 rounded-xl font-bold shadow-sm transition-colors flex items-center justify-center gap-2 text-xs sm:text-sm"
        >
          ➕ Registrar Nuevo Paciente
        </button>
      </div>

      <div className="flex flex-col md:flex-row gap-3 mb-4">
        <div className="flex-1 flex gap-2">
          <input
            type="text"
            placeholder="🔍 Escribe mínimo 2 letras de Cédula, Nombre o Alias..."
            value={busquedaTexto}
            onChange={(e) => {
              setVisibles(50);
              setBusquedaTexto(e.target.value);
            }}
            aria-label="Buscar paciente por cédula, nombre o alias"
            className="flex-1 p-2.5 sm:p-3 border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-blue-500 shadow-sm text-sm font-medium bg-gray-50 focus:bg-white text-gray-900"
          />
          {buscando && hayTermino && (
            <div className="flex items-center text-xs font-bold text-blue-700 px-2 shrink-0 animate-pulse">
              Buscando... ☁️
            </div>
          )}
        </div>

        <div className="inline-flex flex-wrap rounded-xl bg-slate-100 p-1 border border-slate-200 self-start">
          {[
            { id: 'todos', label: 'Todos' },
            { id: 'adultos', label: 'Adultos' },
            { id: 'menores', label: 'Menores' },
            { id: 'incompletos', label: `Incompletos (${pacientesIncompletos.length})` },
            { id: 'desactivados', label: `Desactivados (${pacientesDesactivados.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setVisibles(50);
                setFiltroEdad(tab.id);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                filtroEdad === tab.id ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {pacientesIncompletos.length > 0 && filtroEdad !== 'desactivados' && (
        <div className="mb-5 bg-amber-50 border border-amber-200 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-bold text-amber-950">
            ⚠️ Falta por completar la historia clínica de {pacientesIncompletos[0]?.nombre || 'un paciente'}
            {pacientesIncompletos.length > 1 ? ` y ${pacientesIncompletos.length - 1} más` : ''}.
          </span>
          <button
            type="button"
            onClick={() => {
              setVisibles(50);
              setFiltroEdad('incompletos');
            }}
            className="px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold"
          >
            Ver incompletos para retomar
          </button>
        </div>
      )}

      <div className="space-y-4 sm:space-y-6">
        {filasFiltradasPorGrupo.map((item) => {
          const claveItem = safeString(item?.id) || safeString(item?.cedula) || 'paciente-sin-id';
          const incompleto = filtroEdad !== 'desactivados' && tieneHistoriaClinicaIncompleta(item);
          return (
            <div key={claveItem} className="space-y-1.5">
              {incompleto && (
                <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-amber-50/90 border border-amber-200 text-xs">
                  <span className="font-bold text-amber-950">
                    ⚠️ Falta por completar la historia clínica de {safeString(item?.nombre) || 'este paciente'}.
                  </span>
                  {typeof iniciarNuevaConsulta === 'function' && (
                    <button
                      type="button"
                      onClick={() => iniciarNuevaConsulta(item)}
                      className="px-2.5 py-1 rounded-lg bg-amber-700 hover:bg-amber-800 text-white font-bold"
                    >
                      Retomar ficha
                    </button>
                  )}
                </div>
              )}
              <TarjetaPaciente
                item={item}
                aliasVisible={Boolean(aliasVisibles?.[claveItem])}
                toggleAlias={toggleAlias}
                abrirExpedienteCompleto={abrirExpedienteCompleto}
                cargarParaEditarClinico={cargarParaEditarClinico}
                iniciarNuevaConsulta={iniciarNuevaConsulta}
                abrirPedido={abrirPedido}
                enviarWhatsApp={enviarWhatsApp}
                manejarBorradoCompleto={manejarBorradoCompleto}
                confirmarAccion={confirmarAccion}
                esAdmin={esAdmin}
              />
            </div>
          );
        })}

        {basePorGrupo.length > limiteActual && (
          <div className="text-center pt-2">
            <button
              type="button"
              onClick={() => setVisibles((v) => v + incremento)}
              className="px-6 py-2.5 rounded-lg font-bold text-white bg-blue-600 hover:bg-blue-700 shadow-md transition-colors text-sm"
            >
              Ver más ({basePorGrupo.length - limiteActual} restantes)
            </button>
            <p className="text-xs text-gray-500 font-medium mt-2">
              Mostrando {Math.min(limiteActual, basePorGrupo.length)} de {basePorGrupo.length}. Usa el buscador para encontrar un paciente específico.
            </p>
          </div>
        )}

        {filasFiltradasPorGrupo.length === 0 && (
          <div className="text-center bg-white p-8 sm:p-12 rounded-xl border border-dashed border-gray-300">
            <p className="text-gray-700 font-bold text-base sm:text-lg mb-2">
              {buscando
                ? 'Buscando coincidencias en el servidor...'
                : busquedaTexto.trim().length >= 2
                ? 'No se encontraron pacientes coincidentes.'
                : 'No hay pacientes en esta categoría.'}
            </p>
            {busquedaTexto.trim().length >= 2 && !buscando && filtroEdad !== 'desactivados' && (
              <button
                type="button"
                onClick={() => {
                  if (typeof crearNuevoPaciente === 'function') {
                    crearNuevoPaciente(busquedaTexto.trim());
                  }
                }}
                className="mt-3 bg-teal-700 text-white px-6 py-2.5 rounded-lg font-bold shadow-md hover:bg-teal-800 transition-colors text-sm"
              >
                ➕ Registrar como Nuevo Paciente
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default memo(ListaTarjetas);