import { useState, useEffect, useMemo } from 'react';
import { supabase } from './supabaseClient';
import { localDb, createUuid, nowIso } from './localDb';
import { hoyISO } from './fichaClinica';
import { safeString } from './utilidades';
import { mostrarAviso } from './avisos';
import { IconoAgenda, IconoBorrar, IconoImprimir } from './componentes/Iconos.jsx';

const KEY_CACHE_CITAS = 'agenda_citas_cache';
const KEY_BITACORA_CITAS = 'agenda_citas_bitacora';
const HORAS_DIA = ['08:00', '09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00', '18:00', '19:00'];
const HORARIOS_RAPIDOS = ['10:00', '11:00', '12:00', '13:00', '16:00', '17:00', '18:00'];

const DURACION_POR_MOTIVO = {
  'Examen visual': 60,
  'Examen visual infantil': 60,
  'Control / Adaptación': 30,
  'Entrega de lentes': 20,
  'Ajuste / Garantía': 15,
};

const LADAS_PAIS = [
  { codigo: '+593', prefijo: '593', pais: 'Ecuador' },
  { codigo: '+57', prefijo: '57', pais: 'Colombia' },
  { codigo: '+51', prefijo: '51', pais: 'Perú' },
  { codigo: '+52', prefijo: '52', pais: 'México' },
  { codigo: '+1', prefijo: '1', pais: 'EE.UU. / Canadá' },
  { codigo: '+34', prefijo: '34', pais: 'España' },
  { codigo: '+54', prefijo: '54', pais: 'Argentina' },
  { codigo: '+56', prefijo: '56', pais: 'Chile' },
];

function sumarDiasISO(fechaISO, delta) {
  const base = new Date(`${fechaISO}T12:00:00`);
  if (Number.isNaN(base.getTime())) return fechaISO;
  base.setDate(base.getDate() + delta);
  return base.toISOString().slice(0, 10);
}

function obtenerSemanaISO(fechaISO) {
  const base = new Date(`${fechaISO}T12:00:00`);
  const dia = base.getDay();
  const diffLunes = dia === 0 ? -6 : 1 - dia;
  const lunes = new Date(base);
  lunes.setDate(base.getDate() + diffLunes);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(lunes);
    d.setDate(lunes.getDate() + i);
    return d.toISOString().slice(0, 10);
  });
}

function obtenerMatrizMes(fechaISO) {
  const [anioStr, mesStr] = fechaISO.split('-');
  const anio = Number(anioStr);
  const mes = Number(mesStr) - 1;
  const primero = new Date(anio, mes, 1, 12, 0, 0);
  const ultimo = new Date(anio, mes + 1, 0, 12, 0, 0);
  const offsetInicio = primero.getDay() === 0 ? 6 : primero.getDay() - 1;
  const celdas = [];
  for (let i = 0; i < offsetInicio; i += 1) {
    celdas.push(null);
  }
  for (let dia = 1; dia <= ultimo.getDate(); dia += 1) {
    const d = new Date(anio, mes, dia, 12, 0, 0);
    celdas.push(d.toISOString().slice(0, 10));
  }
  return celdas;
}

function generarEnlaceGoogleCalendar(citaObj) {
  const fechaLimpia = safeString(citaObj.fecha).replace(/-/g, '');
  const [hh = '10', mm = '00'] = safeString(citaObj.hora).split(':');
  const durMin = DURACION_POR_MOTIVO[citaObj.motivo] || 60;
  const inicioMin = Number(hh) * 60 + Number(mm);
  const finMin = inicioMin + durMin;
  const finHH = String(Math.floor(finMin / 60) % 24).padStart(2, '0');
  const finMM = String(finMin % 60).padStart(2, '0');
  const dates = `${fechaLimpia}T${hh.padStart(2, '0')}${mm.padStart(2, '0')}00/${fechaLimpia}T${finHH}${finMM}00`;
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: `Cita Óptica: ${citaObj.motivo || 'Examen visual'} — VER+ ÓPTICA`,
    dates,
    details: `Paciente: ${citaObj.paciente_nombre}. ${citaObj.notas || ''}`.trim(),
    location: 'VER+ ÓPTICA, Quito',
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

function formatearTelefonoWhatsApp(telCrudo, prefijoPais = '593') {
  const limpio = safeString(telCrudo).replace(/\D/g, '');
  if (!limpio) return '';
  if (limpio.startsWith('0')) return `${prefijoPais}${limpio.slice(1)}`;
  if (limpio.length <= 9) return `${prefijoPais}${limpio}`;
  return limpio;
}

export default function Agenda({
  confirmar,
  historial = [],
  onRegistrarPacienteRapido,
  onIrAExamenPaciente,
  onEliminarPacienteRapido,
}) {
  const hoy = hoyISO();
  const [citas, setCitas] = useState([]);
  const [bitacora, setBitacora] = useState({});
  const [cargando, setCargando] = useState(true);
  const [vistaCalendario, setVistaCalendario] = useState('agenda');
  const [filtroEstado, setFiltroEstado] = useState('todas');
  const [fechaFiltro, setFechaFiltro] = useState(hoy);
  const [modalCompartir, setModalCompartir] = useState(false);

  // Formulario Nueva Cita
  const [pacienteNombre, setPacienteNombre] = useState('');
  const [mostrarSugPac, setMostrarSugPac] = useState(false);
  const [esMenorCita, setEsMenorCita] = useState(false);
  const [telefono, setTelefono] = useState('');
  const [cedula, setCedula] = useState('');
  const [pacienteEsAltaRapida, setPacienteEsAltaRapida] = useState(false);
  const [fechaCita, setFechaCita] = useState(hoy);
  const [horaCita, setHoraCita] = useState('10:00');
  const [motivo, setMotivo] = useState('Examen visual');
  const [notas, setNotas] = useState('');
  const [enviarWhatsAppAlGuardar, setEnviarWhatsAppAlGuardar] = useState(true);
  const [guardando, setGuardando] = useState(false);

  // Submodal Alta Rapida de Paciente desde Agenda
  const [modalAltaRapida, setModalAltaRapida] = useState(false);
  const [altaNombres, setAltaNombres] = useState('');
  const [altaApellidos, setAltaApellidos] = useState('');
  const [altaEsMenor, setAltaEsMenor] = useState(false);
  const [altaLada, setAltaLada] = useState('593');
  const [altaTelefono, setAltaTelefono] = useState('');
  const [altaTutorNombre, setAltaTutorNombre] = useState('');
  const [altaTutorLada, setAltaTutorLada] = useState('593');
  const [altaTutorTel, setAltaTutorTel] = useState('');
  const [guardandoAlta, setGuardandoAlta] = useState(false);

  // Cita seleccionada y modales de gestion (Editar / Reprogramar / Llegada / Cancelar / Historial)
  const [citaSeleccionadaId, setCitaSeleccionadaId] = useState(null);
  const [menuAccionesAbierto, setMenuAccionesAbierto] = useState(false);
  const [modalLlegada, setModalLlegada] = useState(false);
  const [modalEditarCita, setModalEditarCita] = useState(false);
  const [editMotivo, setEditMotivo] = useState('Examen visual');
  const [editNotas, setEditNotas] = useState('');

  const [modalReprogramar, setModalReprogramar] = useState(false);
  const [reprogFecha, setReprogFecha] = useState(hoy);
  const [reprogHora, setReprogHora] = useState('10:00');

  const [modalCancelar, setModalCancelar] = useState(false);
  const [motivoCancelacion, setMotivoCancelacion] = useState('');
  const [eliminarPacienteAlCancelar, setEliminarPacienteAlCancelar] = useState(false);

  const [modalHistorialCita, setModalHistorialCita] = useState(false);

  useEffect(() => {
    let activo = true;
    const cargar = async () => {
      try {
        const [cache, bitCache] = await Promise.all([
          localDb.meta.get(KEY_CACHE_CITAS),
          localDb.meta.get(KEY_BITACORA_CITAS),
        ]);
        if (activo && Array.isArray(cache?.value)) {
          setCitas(cache.value);
        }
        if (activo && bitCache?.value && typeof bitCache.value === 'object') {
          setBitacora(bitCache.value);
        }
        if (navigator.onLine) {
          const { data, error } = await supabase
            .from('citas_agenda')
            .select('*')
            .order('fecha', { ascending: true })
            .order('hora', { ascending: true });
          if (!error && Array.isArray(data) && activo) {
            setCitas(data);
            await localDb.meta.put({ key: KEY_CACHE_CITAS, value: data, updatedAt: nowIso() });
          }
        }
      } catch (e) {
        console.warn('Error cargando agenda:', e);
      } finally {
        if (activo) setCargando(false);
      }
    };
    void cargar();
    return () => {
      activo = false;
    };
  }, []);

  const persistirLocal = async (lista) => {
    setCitas(lista);
    await localDb.meta.put({ key: KEY_CACHE_CITAS, value: lista, updatedAt: nowIso() });
  };

  const registrarEventoBitacora = async (citaId, accion, detalle = '') => {
    const entrada = {
      id: createUuid(),
      fechaHora: nowIso(),
      accion,
      detalle,
    };
    const siguiente = {
      ...bitacora,
      [citaId]: [entrada, ...(bitacora[citaId] || [])],
    };
    setBitacora(siguiente);
    await localDb.meta.put({ key: KEY_BITACORA_CITAS, value: siguiente, updatedAt: nowIso() });
  };

  const citaSeleccionada = useMemo(
    () => citas.find((c) => c.id === citaSeleccionadaId) || null,
    [citas, citaSeleccionadaId]
  );

  // Coincidencias de pacientes del directorio mientras escribe
  const sugerenciasPacientes = useMemo(() => {
    const q = safeString(pacienteNombre).trim().toLowerCase();
    if (q.length < 2) return [];
    const vistos = new Set();
    const res = [];
    for (const p of historial || []) {
      if (!p || !p.nombre || p.nombre === 'CONSUMIDOR FINAL') continue;
      const clave = `${p.cedula || ''}_${p.nombre}`.toLowerCase();
      if (vistos.has(clave)) continue;
      if (
        safeString(p.nombre).toLowerCase().includes(q) ||
        safeString(p.cedula).toLowerCase().includes(q) ||
        safeString(p.telefono).toLowerCase().includes(q)
      ) {
        vistos.add(clave);
        res.push(p);
      }
      if (res.length >= 5) break;
    }
    return res;
  }, [historial, pacienteNombre]);

  const seleccionarPacienteDeLista = (pac) => {
    setPacienteNombre(pac.nombre || '');
    setTelefono(pac.telefono || '');
    setCedula(pac.cedula || '');
    setPacienteEsAltaRapida(safeString(pac.cedula).startsWith('P-'));
    setMostrarSugPac(false);
  };

  const guardarAltaRapidaPaciente = async (e) => {
    e.preventDefault();
    const nom = safeString(altaNombres).trim();
    const ape = safeString(altaApellidos).trim();
    if (!nom || !ape) {
      return mostrarAviso('Escribe nombre(s) y apellidos del paciente.', 'warning');
    }
    const telCrudo = altaEsMenor ? altaTutorTel : altaTelefono;
    const ladaUsada = altaEsMenor ? altaTutorLada : altaLada;
    const telFormateado = formatearTelefonoWhatsApp(telCrudo, ladaUsada);
    if (!telFormateado) {
      return mostrarAviso(
        altaEsMenor ? 'Escribe el teléfono del tutor.' : 'Escribe el teléfono del paciente.',
        'warning'
      );
    }

    setGuardandoAlta(true);
    try {
      const id = createUuid();
      const sufijoFolio = id.replace(/[^A-Za-z0-9]/g, '').slice(0, 6).toUpperCase();
      const folioPac = `PA${sufijoFolio}`;
      const nombreCompleto = `${nom} ${ape}`;
      const datosPac = {
        id,
        fecha: hoy,
        cedula: folioPac,
        nombre: nombreCompleto,
        telefono: telFormateado,
        correo: '',
        fecha_nacimiento: '',
        notas_clinicas: altaEsMenor
          ? `Alta rápida desde Agenda • Menor (Tutor: ${safeString(altaTutorNombre).trim() || 'Representante'})`
          : 'Alta rápida desde Agenda (faltan datos completos)',
        alias: folioPac,
      };

      if (typeof onRegistrarPacienteRapido === 'function') {
        await onRegistrarPacienteRapido(datosPac);
      } else {
        await localDb.patients.put({
          id,
          cedula: folioPac,
          nombre: nombreCompleto,
          telefono: telFormateado,
          updatedAt: nowIso(),
        });
      }

      setPacienteNombre(nombreCompleto);
      setTelefono(telFormateado);
      setCedula(folioPac);
      setEsMenorCita(altaEsMenor);
      setPacienteEsAltaRapida(true);

      setAltaNombres('');
      setAltaApellidos('');
      setAltaTelefono('');
      setAltaTutorNombre('');
      setAltaTutorTel('');
      setAltaEsMenor(false);
      setModalAltaRapida(false);
      mostrarAviso(`Paciente "${nombreCompleto}" creado (${folioPac}) y seleccionado.`, 'success');
    } catch (err) {
      mostrarAviso('No se pudo crear el paciente rápido: ' + (err?.message || 'Error'), 'error');
    } finally {
      setGuardandoAlta(false);
    }
  };

  const abrirWhatsAppCita = (citaObj) => {
    const tel = formatearTelefonoWhatsApp(citaObj.telefono, '593');
    if (!tel) return mostrarAviso('Esta cita no tiene teléfono registrado.', 'warning');
    const urlCal = generarEnlaceGoogleCalendar(citaObj);
    const texto = [
      `Hola ${citaObj.paciente_nombre}, te saludamos de VER+ ÓPTICA para confirmar tu cita:`,
      `📅 Fecha: ${citaObj.fecha}`,
      `⏰ Hora: ${citaObj.hora}`,
      `👓 Motivo: ${citaObj.motivo}`,
      ``,
      `Agrégala a tu Google Calendar aquí:`,
      urlCal,
    ].join('\n');
    window.open(`https://wa.me/${tel}?text=${encodeURIComponent(texto)}`, '_blank', 'noopener,noreferrer');
  };

  const agendarCita = async (e) => {
    e.preventDefault();
    const nombre = safeString(pacienteNombre).trim();
    if (!nombre) return mostrarAviso('Escribe el nombre del paciente.', 'warning');
    if (!navigator.onLine) {
      return mostrarAviso('Para agendar y sincronizar citas con otros equipos se requiere conexión a internet.', 'warning');
    }

    setGuardando(true);
    try {
      const notaFinal = [
        esMenorCita ? 'Paciente menor (teléfono tutor)' : '',
        pacienteEsAltaRapida ? '[Alta rápida · faltan datos]' : '',
        safeString(notas).trim(),
      ]
        .filter(Boolean)
        .join(' • ');

      const nueva = {
        id: createUuid(),
        fecha: fechaCita || hoy,
        hora: horaCita || '10:00',
        paciente_nombre: nombre,
        telefono: safeString(telefono).trim(),
        cedula: safeString(cedula).trim(),
        motivo: safeString(motivo).trim() || 'Examen visual',
        notas: notaFinal,
      };
      const { data, error } = await supabase.rpc('agendar_cita', {
        p_id: nueva.id,
        p_fecha: nueva.fecha,
        p_hora: nueva.hora,
        p_paciente_nombre: nueva.paciente_nombre,
        p_telefono: nueva.telefono,
        p_cedula: nueva.cedula,
        p_motivo: nueva.motivo,
        p_notas: nueva.notas,
      });
      if (error) throw error;

      const citaCreada = data || { ...nueva, estado: 'Pendiente' };
      const ordenadas = [...citas, citaCreada].sort((a, b) =>
        `${a.fecha} ${a.hora}`.localeCompare(`${b.fecha} ${b.hora}`)
      );
      await persistirLocal(ordenadas);
      await registrarEventoBitacora(
        citaCreada.id,
        'Cita creada',
        `${citaCreada.fecha} a las ${citaCreada.hora} • ${citaCreada.motivo}`
      );

      setCitaSeleccionadaId(citaCreada.id);
      setPacienteNombre('');
      setTelefono('');
      setCedula('');
      setNotas('');
      setEsMenorCita(false);
      setPacienteEsAltaRapida(false);
      setFechaFiltro(nueva.fecha);
      mostrarAviso(`Cita agendada para ${nombre} el ${nueva.fecha} a las ${nueva.hora}.`, 'success');
      if (enviarWhatsAppAlGuardar && nueva.telefono) {
        abrirWhatsAppCita(nueva);
      }
    } catch (err) {
      mostrarAviso('No se pudo agendar la cita: ' + (err?.message || 'Error'), 'error');
    } finally {
      setGuardando(false);
    }
  };

  const cambiarEstado = async (cita, nuevoEstado, detalleExtra = '') => {
    if (!navigator.onLine) {
      return mostrarAviso('Se requiere internet para actualizar el estado de la cita.', 'warning');
    }
    try {
      const { error } = await supabase.rpc('actualizar_estado_cita', {
        p_id: cita.id,
        p_estado: nuevoEstado,
      });
      if (error) throw error;
      const actualizadas = citas.map((c) => (c.id === cita.id ? { ...c, estado: nuevoEstado } : c));
      await persistirLocal(actualizadas);
      await registrarEventoBitacora(cita.id, `Estado: ${nuevoEstado}`, detalleExtra);
      mostrarAviso(`Cita marcada como "${nuevoEstado}".`, 'success');
    } catch (err) {
      mostrarAviso('Error actualizando cita: ' + (err?.message || 'Error'), 'error');
    }
  };

  const guardarEdicionCita = async (e) => {
    e.preventDefault();
    if (!citaSeleccionada) return;
    if (!navigator.onLine) {
      return mostrarAviso('Se requiere internet para editar la cita.', 'warning');
    }
    try {
      const { error } = await supabase.rpc('agendar_cita', {
        p_id: citaSeleccionada.id,
        p_fecha: citaSeleccionada.fecha,
        p_hora: citaSeleccionada.hora,
        p_paciente_nombre: citaSeleccionada.paciente_nombre,
        p_telefono: citaSeleccionada.telefono || '',
        p_cedula: citaSeleccionada.cedula || '',
        p_motivo: editMotivo,
        p_notas: editNotas,
      });
      if (error) throw error;
      const actualizadas = citas.map((c) =>
        c.id === citaSeleccionada.id ? { ...c, motivo: editMotivo, notas: editNotas } : c
      );
      await persistirLocal(actualizadas);
      await registrarEventoBitacora(citaSeleccionada.id, 'Cita editada', `${editMotivo} • ${editNotas}`);
      setModalEditarCita(false);
      mostrarAviso('Cambios de la cita guardados.', 'success');
    } catch (err) {
      mostrarAviso('No se pudo editar la cita: ' + (err?.message || 'Error'), 'error');
    }
  };

  const guardarReprogramacion = async (e) => {
    e.preventDefault();
    if (!citaSeleccionada) return;
    if (!navigator.onLine) {
      return mostrarAviso('Se requiere internet para reprogramar la cita.', 'warning');
    }
    try {
      const { error } = await supabase.rpc('agendar_cita', {
        p_id: citaSeleccionada.id,
        p_fecha: reprogFecha,
        p_hora: reprogHora,
        p_paciente_nombre: citaSeleccionada.paciente_nombre,
        p_telefono: citaSeleccionada.telefono || '',
        p_cedula: citaSeleccionada.cedula || '',
        p_motivo: citaSeleccionada.motivo,
        p_notas: citaSeleccionada.notas || '',
      });
      if (error) throw error;
      const actualizadas = citas
        .map((c) =>
          c.id === citaSeleccionada.id ? { ...c, fecha: reprogFecha, hora: reprogHora } : c
        )
        .sort((a, b) => `${a.fecha} ${a.hora}`.localeCompare(`${b.fecha} ${b.hora}`));
      await persistirLocal(actualizadas);
      await registrarEventoBitacora(
        citaSeleccionada.id,
        'Cita reprogramada',
        `Nueva fecha: ${reprogFecha} a las ${reprogHora}`
      );
      setFechaFiltro(reprogFecha);
      setModalReprogramar(false);
      mostrarAviso(`Cita reprogramada para el ${reprogFecha} a las ${reprogHora}.`, 'success');
    } catch (err) {
      mostrarAviso('No se pudo reprogramar: ' + (err?.message || 'Error'), 'error');
    }
  };

  const confirmarCancelacionCita = async (e) => {
    e.preventDefault();
    if (!citaSeleccionada) return;
    const motivoTrim = safeString(motivoCancelacion).trim();
    if (!motivoTrim) {
      return mostrarAviso('Indica el motivo de la cancelación.', 'warning');
    }
    await cambiarEstado(citaSeleccionada, 'Cancelada', `Motivo: ${motivoTrim}`);

    if (eliminarPacienteAlCancelar && citaSeleccionada.cedula) {
      if (typeof onEliminarPacienteRapido === 'function') {
        await onEliminarPacienteRapido(citaSeleccionada.cedula);
      }
      mostrarAviso('Cita cancelada y paciente sin historial eliminado.', 'success');
    }

    setMotivoCancelacion('');
    setEliminarPacienteAlCancelar(false);
    setModalCancelar(false);
  };

  const eliminarCita = async (cita) => {
    const ok = typeof confirmar === 'function'
      ? await confirmar(`¿Eliminar la cita de ${cita.paciente_nombre} (${cita.fecha} ${cita.hora})?`)
      : true;
    if (!ok) return;
    if (!navigator.onLine) {
      return mostrarAviso('Se requiere internet para eliminar la cita.', 'warning');
    }
    try {
      const { error } = await supabase.rpc('eliminar_cita', { p_id: cita.id });
      if (error) throw error;
      await persistirLocal(citas.filter((c) => c.id !== cita.id));
      if (citaSeleccionadaId === cita.id) setCitaSeleccionadaId(null);
      mostrarAviso('Cita eliminada.', 'success');
    } catch (err) {
      mostrarAviso('No se pudo eliminar: ' + (err?.message || 'Error'), 'error');
    }
  };

  const citasDelDiaSeleccionado = useMemo(
    () => citas.filter((c) => safeString(c.fecha) === fechaFiltro),
    [citas, fechaFiltro]
  );

  const conteosEstadoDia = useMemo(() => {
    const res = {
      todas: citasDelDiaSeleccionado.length,
      Pendiente: 0,
      Confirmada: 0,
      'Ya llegó': 0,
      Atendida: 0,
      Cancelada: 0,
    };
    for (const c of citasDelDiaSeleccionado) {
      const est = c.estado || 'Pendiente';
      if (Object.hasOwn(res, est)) res[est] += 1;
    }
    return res;
  }, [citasDelDiaSeleccionado]);

  const citasFiltradasDia = useMemo(() => {
    if (filtroEstado === 'todas') return citasDelDiaSeleccionado;
    return citasDelDiaSeleccionado.filter((c) => (c.estado || 'Pendiente') === filtroEstado);
  }, [citasDelDiaSeleccionado, filtroEstado]);

  const proximaCitaHoy = useMemo(
    () =>
      citas.find(
        (c) =>
          safeString(c.fecha) === hoy &&
          (c.estado === 'Pendiente' || c.estado === 'Confirmada' || !c.estado)
      ) || null,
    [citas, hoy]
  );

  const horasOcupadasForm = useMemo(
    () => new Set(citas.filter((c) => c.fecha === fechaCita && c.estado !== 'Cancelada').map((c) => c.hora)),
    [citas, fechaCita]
  );

  const horariosLibresDia = useMemo(() => {
    const ocupadas = new Set(
      citasDelDiaSeleccionado.filter((c) => c.estado !== 'Cancelada').map((c) => c.hora)
    );
    const libres = HORAS_DIA.filter((h) => !ocupadas.has(h));
    return {
      manana: libres.filter((h) => Number(h.slice(0, 2)) < 13),
      tarde: libres.filter((h) => Number(h.slice(0, 2)) >= 13),
    };
  }, [citasDelDiaSeleccionado]);

  const diasSemana = useMemo(() => obtenerSemanaISO(fechaFiltro), [fechaFiltro]);
  const celdasMes = useMemo(() => obtenerMatrizMes(fechaFiltro), [fechaFiltro]);

  const navegarFecha = (direccion) => {
    if (vistaCalendario === 'semana') {
      setFechaFiltro((f) => sumarDiasISO(f, direccion * 7));
    } else if (vistaCalendario === 'mes') {
      setFechaFiltro((f) => sumarDiasISO(f, direccion * 30));
    } else {
      setFechaFiltro((f) => sumarDiasISO(f, direccion));
    }
  };

  const enlaceWhatsAppPublico = `https://wa.me/593999911209?text=${encodeURIComponent(
    'Hola VER+ ÓPTICA, me gustaría agendar una cita para examen visual.'
  )}`;

  const duracionActual = DURACION_POR_MOTIVO[motivo] || 60;

  return (
    <div className="space-y-4">
      {/* Banner flotante "Cita por llegar" cuando hay pacientes programados hoy */}
      {proximaCitaHoy && (
        <div className="bg-slate-900 text-white rounded-2xl px-4 py-3 shadow-sm flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="px-2 py-0.5 rounded-md bg-teal-500 text-slate-950 text-[10px] font-black uppercase tracking-wider">
              PRÓXIMA CITA HOY
            </span>
            <p className="text-xs sm:text-sm font-bold">
              {proximaCitaHoy.paciente_nombre} — <span className="text-teal-300">{proximaCitaHoy.hora}</span> ({proximaCitaHoy.motivo})
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setFechaFiltro(hoy);
              setCitaSeleccionadaId(proximaCitaHoy.id);
              setModalLlegada(true);
            }}
            className="px-3.5 py-1.5 rounded-xl bg-white hover:bg-slate-100 text-slate-900 text-xs font-black"
          >
            Marcar llegada
          </button>
        </div>
      )}

      {/* Cabecera estilo Clarya con 4 vistas, pildoras de estado y boton Compartir */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap justify-between items-center gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-xl font-black text-slate-900 mr-2">
              <IconoAgenda className="w-5 h-5 text-teal-700 inline-block mr-1.5 -mt-0.5" />
              Agenda
            </h2>
            <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200">
              {[
                { id: 'agenda', label: 'Agenda' },
                { id: 'dia', label: 'Día' },
                { id: 'semana', label: 'Semana' },
                { id: 'mes', label: 'Mes' },
              ].map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setVistaCalendario(v.id)}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition ${
                    vistaCalendario === v.id ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                  }`}
                >
                  {v.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="inline-flex items-center rounded-xl border border-slate-300 bg-white overflow-hidden">
              <button
                type="button"
                onClick={() => navegarFecha(-1)}
                aria-label="Fecha anterior"
                className="px-2.5 py-1.5 text-xs font-black text-slate-700 hover:bg-slate-100"
              >
                ‹
              </button>
              <button
                type="button"
                onClick={() => { setFechaFiltro(hoy); setFechaCita(hoy); }}
                className="px-3 py-1.5 text-xs font-bold text-slate-800 border-x border-slate-200 hover:bg-slate-50"
              >
                Hoy
              </button>
              <button
                type="button"
                onClick={() => navegarFecha(1)}
                aria-label="Fecha siguiente"
                className="px-2.5 py-1.5 text-xs font-black text-slate-700 hover:bg-slate-100"
              >
                ›
              </button>
            </div>

            <input
              type="date"
              aria-label="Filtrar agenda por fecha"
              value={fechaFiltro}
              onChange={(e) => { setFechaFiltro(e.target.value); setFechaCita(e.target.value); }}
              className="px-3 py-1.5 rounded-xl text-xs font-bold border border-slate-300 bg-slate-50 text-slate-900"
            />

            <button
              type="button"
              onClick={() => setModalCompartir(true)}
              className="px-3.5 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold"
            >
              📲 Compartir agenda
            </button>
          </div>
        </div>

        {/* Pildoras de filtro por estado con conteos */}
        <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-100">
          {[
            { id: 'todas', label: `Todas (${conteosEstadoDia.todas})` },
            { id: 'Pendiente', label: `Por confirmar (${conteosEstadoDia.Pendiente})` },
            { id: 'Confirmada', label: `Confirmadas (${conteosEstadoDia.Confirmada})` },
            { id: 'Ya llegó', label: `Ya llegaron (${conteosEstadoDia['Ya llegó']})` },
            { id: 'Atendida', label: `Finalizadas (${conteosEstadoDia.Atendida})` },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFiltroEstado(f.id)}
              className={`px-3 py-1 rounded-full text-xs font-bold border transition ${
                filtroEstado === f.id
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Layout de 12 columnas: Formulario izquierda (4) + Calendario centro (5) + Cita seleccionada / Horarios libres (3) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Columna 1: Nueva cita */}
        <form onSubmit={agendarCita} className="lg:col-span-4 bg-white rounded-2xl shadow-sm border border-slate-200 p-5 space-y-3.5">
          <div className="flex items-center justify-between">
            <h3 className="font-black text-slate-900 text-base">+ Nueva Cita</h3>
            <button
              type="button"
              onClick={() => setModalAltaRapida(true)}
              className="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 text-xs font-bold"
              title="Crear paciente nuevo rápido sin salir de la cita"
            >
              + Alta rápida paciente
            </button>
          </div>

          <div className="relative">
            <label htmlFor="cita-nombre" className="block text-xs font-bold text-slate-700 mb-1">Paciente *</label>
            <input
              id="cita-nombre"
              type="text"
              value={pacienteNombre}
              onChange={(e) => {
                setPacienteNombre(e.target.value);
                setMostrarSugPac(true);
              }}
              onFocus={() => setMostrarSugPac(true)}
              placeholder="Busca por nombre o escribe uno nuevo..."
              className="w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 focus:bg-white text-sm font-semibold text-slate-900"
              required
            />
            {mostrarSugPac && sugerenciasPacientes.length > 0 && (
              <div className="absolute left-0 right-0 top-full mt-1 bg-white border border-slate-200 rounded-xl shadow-lg z-30 divide-y divide-slate-100">
                {sugerenciasPacientes.map((pac) => (
                  <button
                    key={pac.id || pac.cedula}
                    type="button"
                    onClick={() => seleccionarPacienteDeLista(pac)}
                    className="w-full text-left px-3 py-2 text-xs hover:bg-teal-50 flex justify-between items-center"
                  >
                    <strong className="text-slate-900">{pac.nombre}</strong>
                    <span className="text-slate-500 font-mono">{pac.telefono || pac.cedula}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={esMenorCita}
              onChange={(e) => setEsMenorCita(e.target.checked)}
              className="h-4 w-4 accent-indigo-600"
            />
            <span>¿Es menor de edad? (usar teléfono del tutor)</span>
          </label>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="cita-tel" className="block text-xs font-bold text-slate-700 mb-1">
                {esMenorCita ? 'Teléfono tutor (+593)' : 'Teléfono'}
              </label>
              <input
                id="cita-tel"
                type="tel"
                value={telefono}
                onChange={(e) => setTelefono(e.target.value)}
                placeholder="099..."
                className="w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 text-sm text-slate-900"
              />
            </div>
            <div>
              <label htmlFor="cita-cedula" className="block text-xs font-bold text-slate-700 mb-1">Cédula / Folio</label>
              <input
                id="cita-cedula"
                type="text"
                value={cedula}
                onChange={(e) => setCedula(e.target.value)}
                className="w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 text-sm text-slate-900"
              />
            </div>
          </div>

          <div>
            <div className="flex justify-between items-center mb-1">
              <label htmlFor="cita-motivo" className="block text-xs font-bold text-slate-700">Tipo de cita</label>
              <span className="text-[11px] font-bold text-indigo-700">{duracionActual} min</span>
            </div>
            <select
              id="cita-motivo"
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              className="w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 text-sm font-semibold text-slate-900"
            >
              <option value="Examen visual">Examen visual</option>
              <option value="Examen visual infantil">Examen visual infantil</option>
              <option value="Control / Adaptación">Control / Adaptación</option>
              <option value="Entrega de lentes">Entrega de lentes</option>
              <option value="Ajuste / Garantía">Ajuste / Garantía</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="cita-fecha" className="block text-xs font-bold text-slate-700 mb-1">Fecha</label>
              <input
                id="cita-fecha"
                type="date"
                value={fechaCita}
                onChange={(e) => setFechaCita(e.target.value)}
                className="w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 text-sm font-bold text-slate-900"
                required
              />
            </div>
            <div>
              <label htmlFor="cita-hora" className="block text-xs font-bold text-slate-700 mb-1">Hora</label>
              <input
                id="cita-hora"
                type="time"
                value={horaCita}
                onChange={(e) => setHoraCita(e.target.value)}
                className="w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 text-sm font-bold text-slate-900"
                required
              />
            </div>
          </div>

          <div>
            <p className="text-[11px] font-bold text-slate-500 mb-1.5">Horarios rápidos ({fechaCita})</p>
            <div className="flex flex-wrap gap-1.5">
              {HORARIOS_RAPIDOS.map((h) => {
                const ocupada = horasOcupadasForm.has(h);
                return (
                  <button
                    key={h}
                    type="button"
                    onClick={() => setHoraCita(h)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                      horaCita === h
                        ? 'bg-teal-700 text-white border-teal-700'
                        : ocupada
                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {h}{ocupada ? ' •' : ''}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label htmlFor="cita-notas" className="block text-xs font-bold text-slate-700 mb-1">Observaciones (opcional)</label>
            <input
              id="cita-notas"
              type="text"
              value={notas}
              onChange={(e) => setNotas(e.target.value)}
              placeholder="Ej. Usa lentes de contacto"
              className="w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 text-sm text-slate-900"
            />
          </div>

          <label className="flex items-center gap-2 text-xs font-semibold text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2 cursor-pointer">
            <input
              type="checkbox"
              checked={enviarWhatsAppAlGuardar}
              onChange={(e) => setEnviarWhatsAppAlGuardar(e.target.checked)}
              className="h-4 w-4 accent-emerald-700"
            />
            <span>Abrir WhatsApp con la confirmación al guardar</span>
          </label>

          <button
            type="submit"
            disabled={guardando}
            className="w-full py-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-black text-sm shadow-sm disabled:opacity-50"
          >
            {guardando ? 'Agendando…' : '📅 Guardar Cita'}
          </button>
        </form>

        {/* Columna 2: Vista activa del Calendario */}
        <div className="lg:col-span-5 bg-white rounded-2xl shadow-sm border border-slate-200 p-5 space-y-4">
          <div className="flex justify-between items-center">
            <h3 className="font-black text-slate-900 text-base">
              {vistaCalendario === 'semana'
                ? `Semana del ${diasSemana[0]}`
                : vistaCalendario === 'mes'
                ? `Mes ${fechaFiltro.slice(0, 7)}`
                : `Citas del ${fechaFiltro}`}
            </h3>
            <span className="text-xs font-bold text-slate-500">
              {citasFiltradasDia.length} cita(s)
            </span>
          </div>

          {cargando ? (
            <p className="text-sm text-slate-500 py-8 text-center">Cargando agenda…</p>
          ) : vistaCalendario === 'agenda' ? (
            citasFiltradasDia.length === 0 ? (
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500 font-medium">
                No hay citas en este filtro para el {fechaFiltro}.
              </div>
            ) : (
              <div className="space-y-3">
                {citasFiltradasDia.map((c) => {
                  const seleccionada = c.id === citaSeleccionadaId;
                  return (
                    <div
                      key={c.id}
                      onClick={() => {
                        setCitaSeleccionadaId(c.id);
                        setMenuAccionesAbierto(false);
                      }}
                      className={`border rounded-xl p-3.5 space-y-2.5 cursor-pointer transition ${
                        seleccionada
                          ? 'border-slate-900 bg-slate-50 ring-1 ring-slate-900'
                          : 'border-slate-200 bg-white hover:bg-slate-50/70'
                      }`}
                    >
                      <div className="flex justify-between items-start gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 rounded-lg bg-slate-900 text-white text-xs font-black tabular-nums">{c.hora}</span>
                            <span className="font-black text-slate-900 text-sm">{c.paciente_nombre}</span>
                          </div>
                          <p className="text-xs text-slate-600 mt-1">
                            {c.motivo}{c.telefono ? ` • 📱 ${c.telefono}` : ''}
                          </p>
                        </div>
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-teal-50 text-teal-800 border border-teal-200">
                          {c.estado || 'Pendiente'}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : vistaCalendario === 'dia' ? (
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
              {HORAS_DIA.map((hora) => {
                const citaHora = citasDelDiaSeleccionado.find((c) => c.hora === hora && c.estado !== 'Cancelada');
                return (
                  <div key={hora} className="flex items-stretch text-xs">
                    <div className="w-16 py-2.5 px-2 bg-slate-50 border-r border-slate-200 font-bold text-slate-500 tabular-nums">
                      {hora}
                    </div>
                    {citaHora ? (
                      <button
                        type="button"
                        onClick={() => setCitaSeleccionadaId(citaHora.id)}
                        className="flex-1 p-2 bg-teal-50/80 hover:bg-teal-100/70 flex justify-between items-center text-left"
                      >
                        <div>
                          <strong className="text-teal-950 block">{citaHora.paciente_nombre}</strong>
                          <span className="text-[11px] text-teal-800">{citaHora.motivo}</span>
                        </div>
                        <span className="px-2 py-0.5 rounded-full bg-white text-[10px] font-bold border border-teal-200">
                          {citaHora.estado || 'Pendiente'}
                        </span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => { setFechaCita(fechaFiltro); setHoraCita(hora); }}
                        className="flex-1 p-2 text-left text-slate-400 hover:bg-indigo-50/50 hover:text-indigo-700 transition"
                      >
                        + Agendar a las {hora}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          ) : vistaCalendario === 'semana' ? (
            <div className="space-y-2">
              {diasSemana.map((diaISO) => {
                const delDia = citas.filter((c) => safeString(c.fecha) === diaISO && c.estado !== 'Cancelada');
                const esSeleccionado = diaISO === fechaFiltro;
                return (
                  <button
                    key={diaISO}
                    type="button"
                    onClick={() => { setFechaFiltro(diaISO); setFechaCita(diaISO); setVistaCalendario('agenda'); }}
                    className={`w-full text-left p-3 rounded-xl border transition flex justify-between items-center ${
                      esSeleccionado ? 'border-teal-600 bg-teal-50/40' : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div>
                      <span className="font-black text-slate-900 text-xs">{diaISO}</span>
                      {diaISO === hoy && <span className="ml-2 text-[10px] font-bold text-teal-700">(Hoy)</span>}
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {delDia.length === 0
                          ? 'Sin citas'
                          : delDia.map((x) => `${x.hora} ${x.paciente_nombre}`).join(' • ')}
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-slate-100 text-xs font-black text-slate-800">
                      {delDia.length}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-7 gap-1.5 text-center text-xs">
              {['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map((d) => (
                <div key={d} className="font-bold text-slate-400 py-1 text-[11px]">{d}</div>
              ))}
              {celdasMes.map((diaISO, idx) => {
                if (!diaISO) return <div key={`vacio-${idx}`} className="h-12" />;
                const count = citas.filter((c) => safeString(c.fecha) === diaISO && c.estado !== 'Cancelada').length;
                const activo = diaISO === fechaFiltro;
                return (
                  <button
                    key={diaISO}
                    type="button"
                    onClick={() => { setFechaFiltro(diaISO); setFechaCita(diaISO); setVistaCalendario('agenda'); }}
                    className={`h-12 rounded-xl border flex flex-col items-center justify-center transition ${
                      activo
                        ? 'bg-slate-900 text-white border-slate-900'
                        : count > 0
                        ? 'bg-teal-50 border-teal-200 text-teal-950 font-bold'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span className="text-xs">{Number(diaISO.slice(8, 10))}</span>
                    {count > 0 && (
                      <span className={`text-[9px] font-black ${activo ? 'text-teal-300' : 'text-teal-700'}`}>
                        {count} cita{count > 1 ? 's' : ''}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Columna 3: Panel "Cita seleccionada" + Horarios libres */}
        <div className="lg:col-span-3 space-y-4">
          {citaSeleccionada && (
            <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 space-y-3.5 relative">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-teal-700">
                    CITA SELECCIONADA
                  </span>
                  <h3 className="font-black text-slate-900 text-base mt-0.5">
                    {citaSeleccionada.paciente_nombre}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {citaSeleccionada.fecha} • {citaSeleccionada.hora} • {citaSeleccionada.motivo}
                  </p>
                </div>

                {/* Menu 3 puntos */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setMenuAccionesAbierto((v) => !v)}
                    aria-label="Opciones de la cita seleccionada"
                    className="px-2.5 py-1 rounded-lg border border-slate-300 hover:bg-slate-100 text-xs font-black text-slate-800"
                  >
                    •••
                  </button>
                  {menuAccionesAbierto && (
                    <div className="absolute right-0 top-full mt-1 w-48 bg-white border border-slate-200 rounded-xl shadow-xl z-30 py-1 text-xs font-bold text-slate-700">
                      <button
                        type="button"
                        onClick={() => {
                          setEditMotivo(citaSeleccionada.motivo || 'Examen visual');
                          setEditNotas(citaSeleccionada.notas || '');
                          setMenuAccionesAbierto(false);
                          setModalEditarCita(true);
                        }}
                        className="w-full text-left px-3.5 py-2 hover:bg-slate-50"
                      >
                        ✏️ Editar cita
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setReprogFecha(citaSeleccionada.fecha);
                          setReprogHora(citaSeleccionada.hora);
                          setMenuAccionesAbierto(false);
                          setModalReprogramar(true);
                        }}
                        className="w-full text-left px-3.5 py-2 hover:bg-slate-50"
                      >
                        🗓️ Reprogramar
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMenuAccionesAbierto(false);
                          setModalHistorialCita(true);
                        }}
                        className="w-full text-left px-3.5 py-2 hover:bg-slate-50"
                      >
                        📜 Ver historial
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMenuAccionesAbierto(false);
                          setMotivoCancelacion('');
                          setEliminarPacienteAlCancelar(
                            safeString(citaSeleccionada.cedula).startsWith('P-')
                            || /^PA[A-Z0-9]{6}$/.test(safeString(citaSeleccionada.cedula))
                          );
                          setModalCancelar(true);
                        }}
                        className="w-full text-left px-3.5 py-2 text-rose-700 hover:bg-rose-50"
                      >
                        🚫 Cancelar cita
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMenuAccionesAbierto(false);
                          eliminarCita(citaSeleccionada);
                        }}
                        className="w-full text-left px-3.5 py-2 text-red-700 hover:bg-red-50 border-t border-slate-100 flex items-center gap-1.5"
                      >
                        <IconoBorrar className="w-3.5 h-3.5" />
                        <span>Eliminar registro</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {safeString(citaSeleccionada.notas).includes('faltan datos') && (
                <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] font-bold text-amber-900">
                  ⚠️ Paciente con alta rápida · faltan datos completos del expediente.
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                {citaSeleccionada.telefono && (
                  <button
                    type="button"
                    onClick={() => abrirWhatsAppCita(citaSeleccionada)}
                    className="flex-1 py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                  >
                    📲 WhatsApp
                  </button>
                )}

                {citaSeleccionada.estado !== 'Confirmada' && citaSeleccionada.estado !== 'Ya llegó' && (
                  <button
                    type="button"
                    onClick={() => cambiarEstado(citaSeleccionada, 'Confirmada', 'Confirmada por recepción')}
                    className="flex-1 py-2 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold"
                  >
                    ✓ Confirmar
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setModalLlegada(true)}
                  className="w-full py-2.5 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-black"
                >
                  👋 Marcar llegada / Pasar a examen
                </button>
              </div>
            </div>
          )}

          {/* Panel Horarios libres */}
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 space-y-4">
            <div>
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-indigo-700">DISPONIBILIDAD</span>
              <h3 className="font-black text-slate-900 text-base">Horarios libres</h3>
              <p className="text-xs text-slate-500">Para el {fechaFiltro}</p>
            </div>

            <div className="space-y-2">
              <p className="text-[11px] font-extrabold uppercase text-slate-400">Mañana</p>
              {horariosLibresDia.manana.length === 0 ? (
                <p className="text-xs text-slate-400">Sin huecos en la mañana</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {horariosLibresDia.manana.map((h) => (
                    <button
                      key={h}
                      type="button"
                      onClick={() => { setFechaCita(fechaFiltro); setHoraCita(h); }}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-indigo-50 hover:border-indigo-300 text-xs font-bold text-slate-800"
                    >
                      + {h}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-2 pt-2 border-t border-slate-100">
              <p className="text-[11px] font-extrabold uppercase text-slate-400">Tarde</p>
              {horariosLibresDia.tarde.length === 0 ? (
                <p className="text-xs text-slate-400">Sin huecos en la tarde</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {horariosLibresDia.tarde.map((h) => (
                    <button
                      key={h}
                      type="button"
                      onClick={() => { setFechaCita(fechaFiltro); setHoraCita(h); }}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-indigo-50 hover:border-indigo-300 text-xs font-bold text-slate-800"
                    >
                      + {h}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Submodal Alta Rapida de Paciente */}
      {modalAltaRapida && (
        <div
          className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center z-50 p-4"
          onClick={(e) => e.target === e.currentTarget && setModalAltaRapida(false)}
        >
          <form
            onSubmit={guardarAltaRapidaPaciente}
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md p-6 space-y-4"
          >
            <div>
              <h3 className="font-black text-slate-900 text-lg">Alta rápida de paciente</h3>
              <p className="text-xs text-slate-500">
                Crea el contacto al instante para agendar su cita; completarás sus datos clínicos cuando llegue.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="alta-nombres" className="block text-xs font-bold text-slate-700 mb-1">
                  Nombre(s) *
                </label>
                <input
                  id="alta-nombres"
                  type="text"
                  value={altaNombres}
                  onChange={(e) => setAltaNombres(e.target.value)}
                  placeholder="Ej. Valeria"
                  className="w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 text-sm text-slate-900"
                  required
                />
              </div>
              <div>
                <label htmlFor="alta-apellidos" className="block text-xs font-bold text-slate-700 mb-1">
                  Apellidos *
                </label>
                <input
                  id="alta-apellidos"
                  type="text"
                  value={altaApellidos}
                  onChange={(e) => setAltaApellidos(e.target.value)}
                  placeholder="Ej. Morales"
                  className="w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 text-sm text-slate-900"
                  required
                />
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={altaEsMenor}
                onChange={(e) => setAltaEsMenor(e.target.checked)}
                className="h-4 w-4 accent-indigo-600"
              />
              <span>¿Es menor de edad?</span>
            </label>

            {!altaEsMenor ? (
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label htmlFor="alta-lada" className="block text-xs font-bold text-slate-700 mb-1">Lada</label>
                  <select
                    id="alta-lada"
                    value={altaLada}
                    onChange={(e) => setAltaLada(e.target.value)}
                    className="w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 text-xs font-bold text-slate-900"
                  >
                    {LADAS_PAIS.map((l) => (
                      <option key={l.prefijo} value={l.prefijo}>
                        {l.codigo} ({l.pais})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-span-2">
                  <label htmlFor="alta-tel" className="block text-xs font-bold text-slate-700 mb-1">Teléfono *</label>
                  <input
                    id="alta-tel"
                    type="tel"
                    value={altaTelefono}
                    onChange={(e) => setAltaTelefono(e.target.value)}
                    placeholder="0999999999"
                    className="w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 text-sm text-slate-900"
                    required
                  />
                </div>
              </div>
            ) : (
              <div className="rounded-xl bg-indigo-50/60 border border-indigo-200 p-3 space-y-2.5">
                <div>
                  <label htmlFor="alta-tutor-nom" className="block text-xs font-bold text-indigo-950 mb-1">
                    Nombre del tutor responsable
                  </label>
                  <input
                    id="alta-tutor-nom"
                    type="text"
                    value={altaTutorNombre}
                    onChange={(e) => setAltaTutorNombre(e.target.value)}
                    placeholder="Ej. Carlos Morales"
                    className="w-full p-2 border border-slate-300 rounded-xl bg-white text-xs text-slate-900"
                  />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label htmlFor="alta-tutor-lada" className="block text-xs font-bold text-indigo-950 mb-1">Lada tutor</label>
                    <select
                      id="alta-tutor-lada"
                      value={altaTutorLada}
                      onChange={(e) => setAltaTutorLada(e.target.value)}
                      className="w-full p-2 border border-slate-300 rounded-xl bg-white text-xs font-bold text-slate-900"
                    >
                      {LADAS_PAIS.map((l) => (
                        <option key={l.prefijo} value={l.prefijo}>
                          {l.codigo}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="col-span-2">
                    <label htmlFor="alta-tutor-tel" className="block text-xs font-bold text-indigo-950 mb-1">
                      Teléfono del tutor *
                    </label>
                    <input
                      id="alta-tutor-tel"
                      type="tel"
                      value={altaTutorTel}
                      onChange={(e) => setAltaTutorTel(e.target.value)}
                      placeholder="0999999999"
                      className="w-full p-2 border border-slate-300 rounded-xl bg-white text-xs text-slate-900"
                      required
                    />
                  </div>
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalAltaRapida(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={guardandoAlta}
                className="px-5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold disabled:opacity-50"
              >
                {guardandoAlta ? 'Creando…' : 'Crear y seleccionar'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Llegada del paciente ("Llego [Nombre] - Completa su expediente") */}
      {modalLlegada && citaSeleccionada && (
        <div
          className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center z-50 p-4"
          onClick={(e) => e.target === e.currentTarget && setModalLlegada(false)}
        >
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md p-6 space-y-4">
            <h3 className="font-black text-slate-900 text-lg">
              Llegó {citaSeleccionada.paciente_nombre}
            </h3>
            <p className="text-xs text-slate-600">
              Puedes marcar su llegada en recepción o pasar directamente a la ficha clínica para completar sus datos y realizar el examen visual.
            </p>
            <div className="flex flex-col gap-2 pt-2">
              <button
                type="button"
                onClick={async () => {
                  await cambiarEstado(citaSeleccionada, 'Ya llegó', 'Paciente en sala de espera');
                  setModalLlegada(false);
                }}
                className="w-full py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-900 text-xs font-bold"
              >
                ✓ Solo marcar "Ya llegó" en sala de espera
              </button>
              <button
                type="button"
                onClick={async () => {
                  await cambiarEstado(citaSeleccionada, 'Atendida', 'Pasó a examen visual');
                  setModalLlegada(false);
                  if (typeof onIrAExamenPaciente === 'function') {
                    onIrAExamenPaciente({
                      nombre: citaSeleccionada.paciente_nombre,
                      telefono: citaSeleccionada.telefono || '',
                      cedula: citaSeleccionada.cedula || '',
                    });
                  }
                }}
                className="w-full py-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-black"
              >
                🩺 Marcar llegada e ir directo a Examen Clínico
              </button>
              <button
                type="button"
                onClick={() => setModalLlegada(false)}
                className="w-full py-2 text-xs font-bold text-slate-500"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Editar Cita */}
      {modalEditarCita && citaSeleccionada && (
        <div
          className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center z-50 p-4"
          onClick={(e) => e.target === e.currentTarget && setModalEditarCita(false)}
        >
          <form onSubmit={guardarEdicionCita} className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md p-6 space-y-4">
            <h3 className="font-black text-slate-900 text-lg">Editar cita — {citaSeleccionada.paciente_nombre}</h3>
            <div>
              <label htmlFor="edit-motivo" className="block text-xs font-bold text-slate-700 mb-1">Tipo de cita</label>
              <select
                id="edit-motivo"
                value={editMotivo}
                onChange={(e) => setEditMotivo(e.target.value)}
                className="w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 text-sm font-semibold"
              >
                <option value="Examen visual">Examen visual</option>
                <option value="Examen visual infantil">Examen visual infantil</option>
                <option value="Control / Adaptación">Control / Adaptación</option>
                <option value="Entrega de lentes">Entrega de lentes</option>
                <option value="Ajuste / Garantía">Ajuste / Garantía</option>
              </select>
            </div>
            <div>
              <label htmlFor="edit-notas" className="block text-xs font-bold text-slate-700 mb-1">Observaciones</label>
              <textarea
                id="edit-notas"
                value={editNotas}
                onChange={(e) => setEditNotas(e.target.value)}
                rows={3}
                className="w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setModalEditarCita(false)} className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold">Cancelar</button>
              <button type="submit" className="px-5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold">Guardar cambios</button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Reprogramar Cita */}
      {modalReprogramar && citaSeleccionada && (
        <div
          className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center z-50 p-4"
          onClick={(e) => e.target === e.currentTarget && setModalReprogramar(false)}
        >
          <form onSubmit={guardarReprogramacion} className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md p-6 space-y-4">
            <h3 className="font-black text-slate-900 text-lg">Reprogramar cita</h3>
            <p className="text-xs text-slate-500">Paciente: <strong>{citaSeleccionada.paciente_nombre}</strong></p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="rep-fecha" className="block text-xs font-bold text-slate-700 mb-1">Nueva fecha</label>
                <input
                  id="rep-fecha"
                  type="date"
                  value={reprogFecha}
                  onChange={(e) => setReprogFecha(e.target.value)}
                  className="w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 text-sm font-bold"
                  required
                />
              </div>
              <div>
                <label htmlFor="rep-hora" className="block text-xs font-bold text-slate-700 mb-1">Nueva hora</label>
                <input
                  id="rep-hora"
                  type="time"
                  value={reprogHora}
                  onChange={(e) => setReprogHora(e.target.value)}
                  className="w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 text-sm font-bold"
                  required
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {HORARIOS_RAPIDOS.map((h) => (
                <button
                  key={h}
                  type="button"
                  onClick={() => setReprogHora(h)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold border ${
                    reprogHora === h ? 'bg-slate-900 text-white border-slate-900' : 'bg-slate-50 text-slate-700 border-slate-200'
                  }`}
                >
                  {h}
                </button>
              ))}
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setModalReprogramar(false)} className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold">Cancelar</button>
              <button type="submit" className="px-5 py-2 rounded-xl bg-teal-700 text-white text-xs font-bold">Reprogramar</button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Cancelar Cita */}
      {modalCancelar && citaSeleccionada && (
        <div
          className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center z-50 p-4"
          onClick={(e) => e.target === e.currentTarget && setModalCancelar(false)}
        >
          <form onSubmit={confirmarCancelacionCita} className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md p-6 space-y-4">
            <h3 className="font-black text-slate-900 text-lg">Cancelar cita</h3>
            <div>
              <label htmlFor="motivo-cancel" className="block text-xs font-bold text-slate-700 mb-1">
                Motivo de la cancelación *
              </label>
              <textarea
                id="motivo-cancel"
                value={motivoCancelacion}
                onChange={(e) => setMotivoCancelacion(e.target.value)}
                placeholder="Ej. El paciente solicitó reprogramar o no asistió..."
                rows={3}
                className="w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 text-sm"
                required
              />
            </div>

            {(safeString(citaSeleccionada.cedula).startsWith('P-') || /^PA[A-Z0-9]{6}$/.test(safeString(citaSeleccionada.cedula))) && (
              <label className="flex items-start gap-2 text-xs font-semibold text-rose-900 bg-rose-50 border border-rose-200 rounded-xl p-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={eliminarPacienteAlCancelar}
                  onChange={(e) => setEliminarPacienteAlCancelar(e.target.checked)}
                  className="h-4 w-4 accent-rose-600 mt-0.5"
                />
                <span>Este paciente no llegó y no tiene historial — eliminarlo también</span>
              </label>
            )}

            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setModalCancelar(false)} className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold">Volver</button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold">
                {eliminarPacienteAlCancelar ? 'Cancelar y eliminar paciente' : 'Confirmar cancelación'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Historial / Bitacora de la cita */}
      {modalHistorialCita && citaSeleccionada && (
        <div
          className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center z-50 p-4"
          onClick={(e) => e.target === e.currentTarget && setModalHistorialCita(false)}
        >
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md p-6 space-y-4">
            <h3 className="font-black text-slate-900 text-lg">Bitácora de la cita</h3>
            <p className="text-xs text-slate-500">{citaSeleccionada.paciente_nombre} • {citaSeleccionada.fecha} {citaSeleccionada.hora}</p>
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl max-h-64 overflow-y-auto">
              {(bitacora[citaSeleccionada.id] || []).length === 0 ? (
                <p className="p-4 text-xs text-slate-500 text-center">Cita creada el {citaSeleccionada.fecha}.</p>
              ) : (
                (bitacora[citaSeleccionada.id] || []).map((ev) => (
                  <div key={ev.id} className="p-3 text-xs">
                    <div className="flex justify-between font-bold text-slate-900">
                      <span>{ev.accion}</span>
                      <span className="text-slate-400 font-mono text-[10px]">{ev.fechaHora.slice(0, 16).replace('T', ' ')}</span>
                    </div>
                    {ev.detalle && <p className="text-slate-600 mt-0.5">{ev.detalle}</p>}
                  </div>
                ))
              )}
            </div>
            <div className="flex justify-end">
              <button type="button" onClick={() => setModalHistorialCita(false)} className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold">Cerrar</button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Compartir Agenda */}
      {modalCompartir && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center z-50 p-4" onClick={(e) => e.target === e.currentTarget && setModalCompartir(false)}>
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md p-6 space-y-4">
            <h3 className="font-black text-slate-900 text-lg">Compartir agenda de VER+ ÓPTICA</h3>
            <p className="text-xs text-slate-600">
              Comparte este enlace directo en tus redes o imprímelo para que tus pacientes soliciten su examen visual por WhatsApp:
            </p>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-mono break-all text-slate-700">
              {enlaceWhatsAppPublico}
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(enlaceWhatsAppPublico);
                  mostrarAviso('Enlace copiado al portapapeles.', 'success');
                }}
                className="flex-1 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold"
              >
                Copiar enlace
              </button>
              <a
                href={enlaceWhatsAppPublico}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 py-2.5 rounded-xl bg-emerald-700 text-white text-xs font-bold text-center"
              >
                Abrir WhatsApp
              </a>
              <button
                type="button"
                onClick={() => window.print()}
                className="px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-bold inline-flex items-center gap-1"
              >
                <IconoImprimir className="w-3.5 h-3.5" />
                <span>Imprimir</span>
              </button>
            </div>
            <div className="flex justify-end pt-1">
              <button type="button" onClick={() => setModalCompartir(false)} className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700">
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}