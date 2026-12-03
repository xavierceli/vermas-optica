import { useState, useEffect, useMemo } from 'react';
import { supabase } from './supabaseClient';
import { localDb, createUuid, nowIso } from './localDb';
import { hoyISO } from './fichaClinica';
import { safeString } from './utilidades';
import { mostrarAviso } from './avisos';
import { IconoAgenda, IconoBorrar } from './componentes/Iconos.jsx';

const KEY_CACHE_CITAS = 'agenda_citas_cache';
const HORARIOS_SUGERIDOS = ['09:00', '10:00', '11:00', '12:00', '15:00', '16:00', '17:00', '18:00'];

export default function Agenda({ confirmar }) {
  const hoy = hoyISO();
  const [citas, setCitas] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [fechaFiltro, setFechaFiltro] = useState(hoy);
  const [verTodas, setVerTodas] = useState(false);

  const [pacienteNombre, setPacienteNombre] = useState('');
  const [telefono, setTelefono] = useState('');
  const [cedula, setCedula] = useState('');
  const [fechaCita, setFechaCita] = useState(hoy);
  const [horaCita, setHoraCita] = useState('10:00');
  const [motivo, setMotivo] = useState('Examen visual');
  const [notas, setNotas] = useState('');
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

  const agendarCita = async (e) => {
    e.preventDefault();
    const nombre = safeString(pacienteNombre).trim();
    if (!nombre) return mostrarAviso('Escribe el nombre del paciente.', 'warning');
    if (!navigator.onLine) {
      return mostrarAviso('Para agendar y sincronizar citas con otros equipos se requiere conexión a internet.', 'warning');
    }

    setGuardando(true);
    try {
      const nueva = {
        id: createUuid(),
        fecha: fechaCita || hoy,
        hora: horaCita || '10:00',
        paciente_nombre: nombre,
        telefono: safeString(telefono).trim(),
        cedula: safeString(cedula).trim(),
        motivo: safeString(motivo).trim() || 'Examen visual',
        notas: safeString(notas).trim()
      };
      const { data, error } = await supabase.rpc('agendar_cita', {
        p_id: nueva.id,
        p_fecha: nueva.fecha,
        p_hora: nueva.hora,
        p_paciente_nombre: nueva.paciente_nombre,
        p_telefono: nueva.telefono,
        p_cedula: nueva.cedula,
        p_motivo: nueva.motivo,
        p_notas: nueva.notas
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
      setFechaFiltro(nueva.fecha);
      setVerTodas(false);
      mostrarAviso(`Cita agendada para ${nombre} el ${nueva.fecha} a las ${nueva.hora}.`, 'success');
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
        p_estado: nuevoEstado
      });
      if (error) throw error;
      const actualizadas = citas.map(c => (c.id === cita.id ? { ...c, estado: nuevoEstado } : c));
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
      await persistirLocal(citas.filter(c => c.id !== cita.id));
      mostrarAviso('Cita eliminada.', 'success');
    } catch (err) {
      mostrarAviso('No se pudo eliminar: ' + (err?.message || 'Error'), 'error');
    }
  };

  const recordarWhatsApp = (cita) => {
    const limpio = safeString(cita.telefono).replace(/\D/g, '');
    if (!limpio) return mostrarAviso('Esta cita no tiene teléfono registrado.', 'warning');
    const tel = limpio.startsWith('0') ? `593${limpio.slice(1)}` : limpio;
    const texto = `Hola ${cita.paciente_nombre}, te saludamos de VER+ ÓPTICA para recordarte tu cita (${cita.motivo}) el ${cita.fecha} a las ${cita.hora}. ¡Te esperamos!`;
    window.open(`https://wa.me/${tel}?text=${encodeURIComponent(texto)}`, '_blank', 'noopener,noreferrer');
  };

  const citasVisibles = useMemo(() => {
    if (verTodas) return citas.filter(c => safeString(c.fecha) >= hoy);
    return citas.filter(c => safeString(c.fecha) === fechaFiltro);
  }, [citas, fechaFiltro, verTodas, hoy]);

  const horasOcupadas = useMemo(
    () => new Set(citas.filter(c => c.fecha === fechaCita && c.estado !== 'Cancelada').map(c => c.hora)),
    [citas, fechaCita]
  );

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 sm:p-6 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-black text-slate-900"><IconoAgenda className="w-5 h-5 text-teal-700 inline-block mr-1.5 -mt-0.5" />Agenda de Citas</h2>
          <p className="text-xs sm:text-sm text-slate-500 font-medium mt-0.5">
            Programa exámenes visuales, entregas o controles y envía recordatorios por WhatsApp.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => { setVerTodas(false); setFechaFiltro(hoy); }}
            className={`px-3 py-2 rounded-xl text-xs font-bold border ${!verTodas && fechaFiltro === hoy ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-700 border-slate-200'}`}
          >
            Hoy
          </button>
          <button
            type="button"
            onClick={() => setVerTodas(true)}
            className={`px-3 py-2 rounded-xl text-xs font-bold border ${verTodas ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-700 border-slate-200'}`}
          >
            Próximas
          </button>
          <input
            type="date"
            aria-label="Filtrar agenda por fecha"
            value={fechaFiltro}
            onChange={(e) => { setVerTodas(false); setFechaFiltro(e.target.value); }}
            className="px-3 py-1.5 rounded-xl text-xs font-bold border border-slate-300 bg-slate-50 text-slate-900"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Formulario nueva cita */}
        <form onSubmit={agendarCita} className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 space-y-4">
          <h3 className="font-black text-slate-900 text-base">+ Nueva Cita</h3>
          <div>
            <label htmlFor="cita-nombre" className="block text-xs font-bold text-slate-700 mb-1">Paciente</label>
            <input
              id="cita-nombre"
              type="text"
              value={pacienteNombre}
              onChange={(e) => setPacienteNombre(e.target.value)}
              placeholder="Nombre completo"
              className="w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 focus:bg-white text-sm font-semibold text-slate-900"
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="cita-tel" className="block text-xs font-bold text-slate-700 mb-1">Teléfono</label>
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
            <p className="text-[11px] font-bold text-slate-500 mb-1.5">Horarios rápidos</p>
            <div className="flex flex-wrap gap-1.5">
              {HORARIOS_SUGERIDOS.map(h => {
                const ocupada = horasOcupadas.has(h);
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
            <label htmlFor="cita-motivo" className="block text-xs font-bold text-slate-700 mb-1">Motivo</label>
            <select
              id="cita-motivo"
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              className="w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 text-sm font-semibold text-slate-900"
            >
              <option value="Examen visual">Examen visual</option>
              <option value="Control / Adaptación">Control / Adaptación</option>
              <option value="Entrega de lentes">Entrega de lentes</option>
              <option value="Ajuste de armazón">Ajuste de armazón</option>
            </select>
          </div>
          <div>
            <label htmlFor="cita-notas" className="block text-xs font-bold text-slate-700 mb-1">Notas (opcional)</label>
            <input
              id="cita-notas"
              type="text"
              value={notas}
              onChange={(e) => setNotas(e.target.value)}
              placeholder="Ej. Paciente usa lentes de contacto"
              className="w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 text-sm text-slate-900"
            />
          </div>
          <button
            type="submit"
            disabled={guardando}
            className="w-full py-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-black text-sm shadow-sm disabled:opacity-50"
          >
            {guardando ? 'Agendando…' : '📅 Guardar Cita'}
          </button>
        </form>

        {/* Lista de citas */}
        <div className="lg:col-span-2 bg-white rounded-2xl shadow-sm border border-slate-200 p-5 space-y-4">
          <div className="flex justify-between items-center">
            <h3 className="font-black text-slate-900 text-base">
              {verTodas ? 'Próximas citas programadas' : `Citas del ${fechaFiltro}`}
            </h3>
            <span className="text-xs font-bold text-slate-500">{citasVisibles.length} cita(s)</span>
          </div>

          {cargando ? (
            <p className="text-sm text-slate-500 py-6 text-center">Cargando agenda…</p>
          ) : citasVisibles.length === 0 ? (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500 font-medium">
              No hay citas registradas para esta vista.
            </div>
          ) : (
            <div className="space-y-3">
              {citasVisibles.map(c => (
                <div key={c.id} className="border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 bg-slate-50/50">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2.5 py-0.5 rounded-lg bg-slate-900 text-white text-xs font-black">{c.hora}</span>
                      {verTodas && <span className="text-xs font-bold text-slate-600">{c.fecha}</span>}
                      <span className="font-black text-slate-900 text-sm">{c.paciente_nombre}</span>
                    </div>
                    <p className="text-xs text-slate-600 font-medium">
                      {c.motivo}{c.telefono ? ` • 📱 ${c.telefono}` : ''}{c.notas ? ` • ${c.notas}` : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-end">
                    <select
                      aria-label={`Estado de cita de ${c.paciente_nombre}`}
                      value={c.estado || 'Pendiente'}
                      onChange={(e) => cambiarEstado(c, e.target.value)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-800"
                    >
                      <option value="Pendiente">🟡 Pendiente</option>
                      <option value="Confirmada">🔵 Confirmada</option>
                      <option value="Atendida">🟢 Atendida</option>
                      <option value="Cancelada">⚪ Cancelada</option>
                    </select>
                    {c.telefono && (
                      <button
                        type="button"
                        onClick={() => recordarWhatsApp(c)}
                        className="px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold"
                      >
                        📲 WhatsApp
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => eliminarCita(c)}
                      aria-label={`Eliminar cita de ${c.paciente_nombre}`}
                      className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-red-50 text-red-700 border border-red-200 text-xs font-bold inline-flex items-center justify-center"
                    >
                      <IconoBorrar className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
