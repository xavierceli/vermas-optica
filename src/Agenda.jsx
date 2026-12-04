import { useState, useEffect, useMemo } from 'react';
import { supabase } from './supabaseClient';
import { localDb, createUuid, nowIso } from './localDb';
import { hoyISO } from './fichaClinica';
import { safeString } from './utilidades';
import { mostrarAviso } from './avisos';
import { IconoAgenda, IconoBorrar, IconoImprimir } from './componentes/Iconos.jsx';

const KEY_CACHE_CITAS = 'agenda_citas_cache';
const HORAS_DIA = ['08:00', '09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00', '18:00', '19:00'];
const DURACION_POR_MOTIVO = {
  'Examen visual': 60,
  'Examen visual infantil': 60,
  'Control / Adaptación': 30,
  'Entrega de lentes': 20,
  'Ajuste de armazón': 15,
};

function sumarDiasISO(fechaISO, delta) {
  const base = new Date(`${fechaISO}T12:00:00`);
  if (Number.isNaN(base.getTime())) return fechaISO;
  base.setDate(base.getDate() + delta);
  return base.toISOString().slice(0, 10);
}

function obtenerSemanaISO(fechaISO) {
  const base = new Date(`${fechaISO}T12:00:00`);
  const dia = base.getDay(); // 0 dom - 6 sab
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

export default function Agenda({ confirmar }) {
  const hoy = hoyISO();
  const [citas, setCitas] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [vistaCalendario, setVistaCalendario] = useState('agenda'); // 'agenda' | 'dia' | 'semana' | 'mes'
  const [fechaFiltro, setFechaFiltro] = useState(hoy);
  const [modalCompartir, setModalCompartir] = useState(false);

  const [pacienteNombre, setPacienteNombre] = useState('');
  const [esMenorCita, setEsMenorCita] = useState(false);
  const [telefono, setTelefono] = useState('');
  const [cedula, setCedula] = useState('');
  const [fechaCita, setFechaCita] = useState(hoy);
  const [horaCita, setHoraCita] = useState('10:00');
  const [motivo, setMotivo] = useState('Examen visual');
  const [notas, setNotas] = useState('');
  const [enviarWhatsAppAlGuardar, setEnviarWhatsAppAlGuardar] = useState(false);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    let activo = true;
    const cargar = async () => {
      try {
        const cache = await localDb.meta.get(KEY_CACHE_CITAS);
        if (activo && Array.isArray(cache?.value)) {
          setCitas(cache.value);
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

  const abrirWhatsAppCita = (citaObj) => {
    const limpio = safeString(citaObj.telefono).replace(/\D/g, '');
    if (!limpio) return mostrarAviso('Esta cita no tiene teléfono registrado.', 'warning');
    const tel = limpio.startsWith('0') ? `593${limpio.slice(1)}` : limpio;
    const texto = `Hola ${citaObj.paciente_nombre}, te saludamos de VER+ ÓPTICA para confirmar tu cita (${citaObj.motivo}) el ${citaObj.fecha} a las ${citaObj.hora}. ¡Te esperamos!`;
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

      const ordenadas = [...citas, data].sort((a, b) =>
        `${a.fecha} ${a.hora}`.localeCompare(`${b.fecha} ${b.hora}`)
      );
      await persistirLocal(ordenadas);
      setPacienteNombre('');
      setTelefono('');
      setCedula('');
      setNotas('');
      setEsMenorCita(false);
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

  const cambiarEstado = async (cita, nuevoEstado) => {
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
    } catch (err) {
      mostrarAviso('Error actualizando cita: ' + (err?.message || 'Error'), 'error');
    }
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
      mostrarAviso('Cita eliminada.', 'success');
    } catch (err) {
      mostrarAviso('No se pudo eliminar: ' + (err?.message || 'Error'), 'error');
    }
  };

  const citasDelDiaSeleccionado = useMemo(
    () => citas.filter((c) => safeString(c.fecha) === fechaFiltro),
    [citas, fechaFiltro]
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
    <div className="space-y-5">
      {/* Cabecera estilo Clarya con 4 vistas y boton Compartir */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-4 sm:p-5 flex flex-wrap justify-between items-center gap-3">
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

      {/* Layout de 12 columnas: Formulario izquierda (4) + Calendario centro (5) + Horarios libres derecha (3) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Columna 1: Nueva cita */}
        <form onSubmit={agendarCita} className="lg:col-span-4 bg-white rounded-2xl shadow-sm border border-slate-200 p-5 space-y-3.5">
          <h3 className="font-black text-slate-900 text-base">+ Nueva Cita</h3>
          <div>
            <label htmlFor="cita-nombre" className="block text-xs font-bold text-slate-700 mb-1">Paciente</label>
            <input
              id="cita-nombre"
              type="text"
              value={pacienteNombre}
              onChange={(e) => setPacienteNombre(e.target.value)}
              placeholder="Nombre completo del paciente"
              className="w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 focus:bg-white text-sm font-semibold text-slate-900"
              required
            />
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
              <label htmlFor="cita-cedula" className="block text-xs font-bold text-slate-700 mb-1">Cédula (opcional)</label>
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
              <option value="Ajuste de armazón">Ajuste de armazón</option>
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
            <p className="text-[11px] font-bold text-slate-500 mb-1.5">Horarios disponibles ({fechaCita})</p>
            <div className="flex flex-wrap gap-1.5">
              {HORAS_DIA.slice(1, 11).map((h) => {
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
            <label htmlFor="cita-notas" className="block text-xs font-bold text-slate-700 mb-1">Notas (opcional)</label>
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
            <span>Abrir WhatsApp con confirmación al guardar</span>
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
              {citasDelDiaSeleccionado.length} cita(s) hoy
            </span>
          </div>

          {cargando ? (
            <p className="text-sm text-slate-500 py-8 text-center">Cargando agenda…</p>
          ) : vistaCalendario === 'agenda' ? (
            citasDelDiaSeleccionado.length === 0 ? (
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500 font-medium">
                No hay citas registradas para el {fechaFiltro}.
              </div>
            ) : (
              <div className="space-y-3">
                {citasDelDiaSeleccionado.map((c) => (
                  <div key={c.id} className="border border-slate-200 rounded-xl p-3.5 space-y-2.5 bg-slate-50/50">
                    <div className="flex justify-between items-start gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded-lg bg-slate-900 text-white text-xs font-black tabular-nums">{c.hora}</span>
                          <span className="font-black text-slate-900 text-sm">{c.paciente_nombre}</span>
                        </div>
                        <p className="text-xs text-slate-600 mt-1">
                          {c.motivo}{c.telefono ? ` • 📱 ${c.telefono}` : ''}{c.notas ? ` • ${c.notas}` : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => eliminarCita(c)}
                        aria-label={`Eliminar cita de ${c.paciente_nombre}`}
                        className="p-1.5 rounded-lg bg-white hover:bg-red-50 text-red-700 border border-red-200"
                      >
                        <IconoBorrar className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-200/60">
                      <select
                        aria-label={`Estado de cita de ${c.paciente_nombre}`}
                        value={c.estado || 'Pendiente'}
                        onChange={(e) => cambiarEstado(c, e.target.value)}
                        className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-800"
                      >
                        <option value="Pendiente">🟡 Pendiente</option>
                        <option value="Confirmada">🔵 Confirmada</option>
                        <option value="Atendida">🟢 Atendida</option>
                        <option value="Cancelada">⚪ Cancelada</option>
                      </select>
                      {c.telefono && (
                        <button
                          type="button"
                          onClick={() => abrirWhatsAppCita(c)}
                          className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold"
                        >
                          📲 Recordar WhatsApp
                        </button>
                      )}
                    </div>
                  </div>
                ))}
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
                      <div className="flex-1 p-2 bg-teal-50/80 flex justify-between items-center">
                        <div>
                          <strong className="text-teal-950 block">{citaHora.paciente_nombre}</strong>
                          <span className="text-[11px] text-teal-800">{citaHora.motivo}</span>
                        </div>
                        <span className="px-2 py-0.5 rounded-full bg-white text-[10px] font-bold border border-teal-200">
                          {citaHora.estado || 'Pendiente'}
                        </span>
                      </div>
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

        {/* Columna 3: Panel lateral "Horarios libres" */}
        <div className="lg:col-span-3 bg-white rounded-2xl shadow-sm border border-slate-200 p-5 space-y-4">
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

      {/* Modal Compartir Agenda (WhatsApp directo y tarjeta imprimible) */}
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