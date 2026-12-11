import { memo, useState, useMemo } from 'react';
import { safeString, calcularEdad } from '../utilidades.js';
import TarjetaPaciente from './TarjetaPaciente.jsx';
import { IconoBuscar, IconoMas, IconoHistorial } from './Iconos.jsx';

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
    <div className="bg-white rounded-2xl shadow-sm p-4 sm:p-6 border border-slate-200/90">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 sm:gap-4 mb-5 pb-4 border-b border-slate-100">
        <div>
          <span className="text-[11px] font-black uppercase tracking-widest text-teal-700 block mb-0.5">
            Expedientes Clínicos
          </span>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
              Directorio e Historial de Pacientes
            </h2>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-teal-50 text-teal-800 border border-teal-200 tabular-nums">
              {basePorGrupo.length} paciente(s)
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 font-medium mt-0.5">
            Consulta rápida de última graduación RX, evolución optométrica y estado comercial por paciente.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (typeof crearNuevoPaciente === 'function') {
              crearNuevoPaciente(busquedaTexto.trim());
            }
          }}
          className="w-full sm:w-auto bg-teal-700 hover:bg-teal-800 text-white px-5 py-2.5 rounded-xl font-bold shadow-sm transition-colors flex items-center justify-center gap-2 text-xs sm:text-sm shrink-0"
        >
          <IconoMas className="w-4 h-4" />
          <span>Registrar Nuevo Paciente</span>
        </button>
      </div>

      <div className="flex flex-col lg:flex-row gap-3 mb-5">
        <div className="flex-1 flex items-center gap-2">
          <div className="relative flex-1">
            <IconoBuscar className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder="Buscar por cédula, nombre completo o alias (mínimo 2 letras)..."
              value={busquedaTexto}
              onChange={(e) => {
                setVisibles(50);
                setBusquedaTexto(e.target.value);
              }}
              aria-label="Buscar paciente por cédula, nombre o alias"
              className="w-full pl-10 pr-3.5 py-2.5 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500 shadow-2xs text-sm font-medium bg-slate-50/80 focus:bg-white text-slate-900 placeholder:text-slate-400 transition-colors"
            />
          </div>
          {buscando && hayTermino && (
            <div className="flex items-center gap-1.5 text-xs font-bold text-teal-700 bg-teal-50 border border-teal-200 px-3 py-2 rounded-xl shrink-0">
              <span className="w-2 h-2 rounded-full bg-teal-600" aria-hidden="true" />
              <span>Buscando...</span>
            </div>
          )}
        </div>

        <div className="inline-flex flex-wrap rounded-xl bg-slate-100/90 p-1 border border-slate-200/80 self-start">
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
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                filtroEdad === tab.id
                  ? 'bg-white text-teal-800 shadow-2xs border border-slate-200/70'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {pacientesIncompletos.length > 0 && filtroEdad !== 'desactivados' && (
        <div className="mb-5 bg-amber-50/80 border border-amber-200 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 font-bold text-amber-950">
            <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" aria-hidden="true" />
            <span>
              Falta por completar la historia clínica de {pacientesIncompletos[0]?.nombre || 'un paciente'}
              {pacientesIncompletos.length > 1 ? ` y ${pacientesIncompletos.length - 1} más` : ''}.
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setVisibles(50);
              setFiltroEdad('incompletos');
            }}
            className="px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold transition-colors"
          >
            Ver incompletos para retomar
          </button>
        </div>
      )}

      <div className="space-y-4 sm:space-y-5">
        {filasFiltradasPorGrupo.map((item) => {
          const claveItem = safeString(item?.id) || safeString(item?.cedula) || 'paciente-sin-id';
          const incompleto = filtroEdad !== 'desactivados' && tieneHistoriaClinicaIncompleta(item);
          return (
            <div key={claveItem} className="space-y-1.5">
              {incompleto && (
                <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-amber-50/80 border border-amber-200 text-xs">
                  <span className="font-bold text-amber-950 flex items-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" aria-hidden="true" />
                    <span>
                      Historia clínica pendiente por completar: {safeString(item?.nombre) || 'este paciente'}.
                    </span>
                  </span>
                  {typeof iniciarNuevaConsulta === 'function' && (
                    <button
                      type="button"
                      onClick={() => iniciarNuevaConsulta(item)}
                      className="px-2.5 py-1 rounded-lg bg-amber-700 hover:bg-amber-800 text-white font-bold transition-colors"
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
          <div className="text-center pt-3">
            <button
              type="button"
              onClick={() => setVisibles((v) => v + incremento)}
              className="px-6 py-2.5 rounded-xl font-bold text-white bg-slate-900 hover:bg-slate-800 shadow-sm transition-colors text-sm"
            >
              Ver más expedientes ({basePorGrupo.length - limiteActual} restantes)
            </button>
            <p className="text-xs text-slate-500 font-medium mt-2">
              Mostrando {Math.min(limiteActual, basePorGrupo.length)} de {basePorGrupo.length}. Usa el buscador para filtrar al instante.
            </p>
          </div>
        )}

        {filasFiltradasPorGrupo.length === 0 && (
          <div className="text-center bg-slate-50/70 p-8 sm:p-12 rounded-2xl border border-dashed border-slate-300">
            <div className="w-11 h-11 rounded-2xl bg-white border border-slate-200 text-slate-400 flex items-center justify-center mx-auto mb-3 shadow-2xs">
              <IconoHistorial className="w-5 h-5" />
            </div>
            <p className="text-slate-700 font-bold text-base sm:text-lg mb-1">
              {buscando
                ? 'Buscando coincidencias en el servidor...'
                : busquedaTexto.trim().length >= 2
                ? 'No se encontraron pacientes coincidentes.'
                : 'No hay pacientes en esta categoría.'}
            </p>
            <p className="text-xs text-slate-500 font-medium">
              Verifica el número de cédula o nombre, o registra un nuevo expediente clínico.
            </p>
            {busquedaTexto.trim().length >= 2 && !buscando && filtroEdad !== 'desactivados' && (
              <button
                type="button"
                onClick={() => {
                  if (typeof crearNuevoPaciente === 'function') {
                    crearNuevoPaciente(busquedaTexto.trim());
                  }
                }}
                className="mt-4 bg-teal-700 text-white px-5 py-2.5 rounded-xl font-bold shadow-sm hover:bg-teal-800 transition-colors text-sm inline-flex items-center gap-2"
              >
                <IconoMas className="w-4 h-4" />
                <span>Registrar como Nuevo Paciente</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default memo(ListaTarjetas);
