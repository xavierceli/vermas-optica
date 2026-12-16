import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { supabase } from './supabaseClient';
import { safeString, buscarPacientesEnSupabase } from './utilidades';
import { normalizeCedula } from './localRepository';
import ExpedientePaciente from './componentes/ExpedientePaciente.jsx';
import ListaTarjetas from './componentes/ListaTarjetas.jsx';
import { listaSegunBusqueda } from './historial';

export default function Historial({
  historialReciente,
  enviarWhatsApp,
  cargarParaEditarClinico,
  iniciarNuevaConsulta,
  recuperarVersionClinica,
  borrarHistoriaClinica,
  archivarConsultaPuntual,
  abrirPedido,
  crearNuevoPaciente,
  confirmarAccion,
  onNuevaVentaPaciente,
  onAgendarCitaPaciente,
  esAdmin = false,
}) {
  const [busquedaTexto, setBusquedaTexto] = useState('');
  const [resultadosBusqueda, setResultadosBusqueda] = useState({ termino: '', datos: [] });
  const [buscando, setBuscando] = useState(false);
  const INCREMENTO = 50;
  const [visibles, setVisibles] = useState(50);
  const filasPorMostrar = visibles;

  const [expedienteActivo, setExpedienteActivo] = useState(null);
  const [registrosPaciente, setRegistrosPaciente] = useState([]);
  const [cargandoExpediente, setCargandoExpediente] = useState(false);

  const [filasExpandidas, setFilasExpandidas] = useState({});
  const [aliasVisibles, setAliasVisibles] = useState({});
  const historialRef = useRef(historialReciente);
  useEffect(() => {
    historialRef.current = historialReciente;
  }, [historialReciente]);

  useEffect(() => {
    const termino = busquedaTexto.trim();
    if (termino.length < 2) return;

    let activo = true;
    const timer = setTimeout(async () => {
      if (activo) setBuscando(true);
      const histLocal = historialRef.current || [];
      const busqueda = termino.toLowerCase();
      const filtradosLocales = histLocal.filter(
        (item) =>
          safeString(item?.nombre).toLowerCase().includes(busqueda) ||
          safeString(item?.cedula).includes(busqueda) ||
          safeString(item?.alias).toLowerCase().includes(busqueda)
      );
      if (activo && filtradosLocales.length > 0) {
        setResultadosBusqueda({ termino, datos: filtradosLocales });
      }

      try {
        if (navigator.onLine) {
          const datos = await buscarPacientesEnSupabase(termino);
          if (!activo) return;
          if (datos && datos.length > 0) {
            setResultadosBusqueda({ termino, datos });
          } else if (filtradosLocales.length === 0) {
            setResultadosBusqueda({ termino, datos: [] });
          }
        }
      } catch {
        console.warn('Búsqueda en nube falló, usando datos locales.');
      } finally {
        if (activo) setBuscando(false);
      }
    }, 300);

    return () => {
      activo = false;
      clearTimeout(timer);
    };
  }, [busquedaTexto]);

  const hayTermino = busquedaTexto.trim().length >= 2;

  const pacientesDesactivados = useMemo(() => {
    const q = busquedaTexto.trim().toLowerCase();
    const vistos = new Set();
    const lista = [];
    for (const item of historialReciente || []) {
      if (!item || safeString(item?.nombre) === 'CONSUMIDOR FINAL') continue;
      const estaArchivado = Boolean(item?.archived_at || item?.archivedAt);
      if (!estaArchivado) continue;
      if (
        q.length >= 2 &&
        !safeString(item?.nombre).toLowerCase().includes(q) &&
        !safeString(item?.cedula).toLowerCase().includes(q) &&
        !safeString(item?.alias).toLowerCase().includes(q)
      ) {
        continue;
      }
      const clave = normalizeCedula(item?.cedula) || safeString(item?.id) || safeString(item?.nombre);
      if (vistos.has(clave)) continue;
      vistos.add(clave);
      lista.push(item);
    }
    return lista;
  }, [historialReciente, busquedaTexto]);

  const pacientesAgrupados = useMemo(() => {
    return listaSegunBusqueda({
      busquedaTexto,
      resultados: resultadosBusqueda,
      historial: historialReciente,
    }).lista;
  }, [busquedaTexto, resultadosBusqueda, historialReciente]);

  const generarClaveConsulta = (r) => {
    const id = safeString(r?.id).trim().replace(/^remote:/, '');
    const fecha = safeString(r?.fecha).trim();
    const cedula = normalizeCedula(r?.cedula);
    return id && !id.startsWith('temp_') ? id : `${cedula}_${fecha}`;
  };

  const abrirExpedienteCompleto = async (paciente) => {
    setExpedienteActivo(paciente);
    setRegistrosPaciente([]);
    setFilasExpandidas({});
    setCargandoExpediente(true);

    const cedulaObjetivo = normalizeCedula(paciente?.cedula);
    if (!cedulaObjetivo) {
      setCargandoExpediente(false);
      return;
    }

    const mapaVisitas = new Map();

    try {
      (historialReciente || [])
        .filter((r) => normalizeCedula(r?.cedula) === cedulaObjetivo)
        .filter((r) => !r?.archived_at && !r?.archivedAt)
        .forEach((r) => {
          const clave = generarClaveConsulta(r);
          mapaVisitas.set(clave, r);
        });

      if (mapaVisitas.size > 0) {
        const listaInicial = Array.from(mapaVisitas.values()).sort((a, b) =>
          safeString(b?.fecha).localeCompare(safeString(a?.fecha))
        );
        setRegistrosPaciente(listaInicial);
      }
    } catch (err) {
      console.warn('Fallo al leer datos locales del paciente:', err);
    }

    try {
      if (navigator.onLine) {
        let datosConsultas = [];

        const pacienteIdReal = safeString(paciente?.patient_id || paciente?.paciente_id).trim();
        if (pacienteIdReal) {
          const resPorPid = await supabase
            .from('consultas_clinicas')
            .select('*')
            .eq('paciente_id', pacienteIdReal)
            .is('archived_at', null)
            .order('fecha', { ascending: false });
          if (resPorPid.data && resPorPid.data.length > 0) {
            datosConsultas = resPorPid.data;
          }
        }

        if (datosConsultas.length === 0) {
          const resVista = await supabase
            .from('vista_pacientes')
            .select('*')
            .eq('cedula', paciente?.cedula)
            .order('fecha', { ascending: false });
          if (resVista.data) datosConsultas = resVista.data;
        }

        if (datosConsultas && datosConsultas.length > 0) {
          datosConsultas
            .filter((d) => !d?.archived_at)
            .forEach((d) => {
              const clave = generarClaveConsulta(d);
              const existente = mapaVisitas.get(clave);
              mapaVisitas.set(clave, { ...existente, ...d });
            });
        }

        const listaFinal = Array.from(mapaVisitas.values()).sort((a, b) =>
          safeString(b?.fecha).localeCompare(safeString(a?.fecha))
        );

        if (listaFinal.length > 0) {
          setRegistrosPaciente(listaFinal);
        }
      }
    } catch (e) {
      console.warn('Supabase no respondió para el expediente completo:', e);
    } finally {
      setCargandoExpediente(false);
    }
  };

  const toggleExpandir = useCallback((id) => {
    setFilasExpandidas((prev) => ({ ...prev, [id]: !prev[id] }));
  }, []);

  const toggleAlias = useCallback((id) => {
    setAliasVisibles((prev) => ({ ...prev, [id]: !prev[id] }));
  }, []);

  const eliminarRegistroDeExpediente = async (reg) => {
    confirmarAccion(
      `¿Deseas archivar únicamente la consulta del ${safeString(reg?.fecha)}?`,
      async () => {
        const archivada = await archivarConsultaPuntual(reg);
        if (archivada) {
          setRegistrosPaciente((prev) => prev.filter((r) => r?.id !== reg?.id));
        }
      }
    );
  };

  const manejarBorradoCompleto = useCallback(
    async (item, opciones) => {
      const cedula = normalizeCedula(item?.cedula);
      const eliminado = await borrarHistoriaClinica(item, opciones);
      if (eliminado) {
        setResultadosBusqueda((prev) => ({
          ...prev,
          datos: (prev.datos || []).filter((d) => normalizeCedula(d?.cedula) !== cedula),
        }));
      }
      return eliminado;
    },
    [borrarHistoriaClinica]
  );

  const claveExpediente = safeString(expedienteActivo?.id) || safeString(expedienteActivo?.cedula);

  if (expedienteActivo) {
    return (
      <ExpedientePaciente
        expediente={expedienteActivo}
        claveExpediente={claveExpediente}
        aliasVisibles={aliasVisibles}
        cargando={cargandoExpediente}
        registros={registrosPaciente}
        filasExpandidas={filasExpandidas}
        onToggleAlias={toggleAlias}
        onToggleExpandir={toggleExpandir}
        onEliminarRegistro={eliminarRegistroDeExpediente}
        onNuevaConsulta={iniciarNuevaConsulta}
        onRecuperarVersion={recuperarVersionClinica}
        confirmarAccion={confirmarAccion}
        onCargarParaEditar={cargarParaEditarClinico}
        onAbrirPedido={abrirPedido}
        onNuevaVentaPaciente={onNuevaVentaPaciente}
        onAgendarCitaPaciente={onAgendarCitaPaciente}
        onVolver={() => {
          setExpedienteActivo(null);
          setRegistrosPaciente([]);
        }}
      />
    );
  }

  return (
    <ListaTarjetas
      busquedaTexto={busquedaTexto}
      setBusquedaTexto={setBusquedaTexto}
      hayTermino={hayTermino}
      pacientesAgrupados={pacientesAgrupados}
      pacientesDesactivados={pacientesDesactivados}
      filasPorMostrar={filasPorMostrar}
      visibles={visibles}
      setVisibles={setVisibles}
      incremento={INCREMENTO}
      buscando={buscando}
      aliasVisibles={aliasVisibles}
      toggleAlias={toggleAlias}
      abrirExpedienteCompleto={abrirExpedienteCompleto}
      cargarParaEditarClinico={cargarParaEditarClinico}
      iniciarNuevaConsulta={iniciarNuevaConsulta}
      abrirPedido={abrirPedido}
      enviarWhatsApp={enviarWhatsApp}
      manejarBorradoCompleto={manejarBorradoCompleto}
      crearNuevoPaciente={crearNuevoPaciente}
      confirmarAccion={confirmarAccion}
      esAdmin={esAdmin}
    />
  );
}