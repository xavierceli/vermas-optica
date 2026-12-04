import { supabase } from '../supabaseClient';

const CLAVE_CAJA_LOCAL = 'vermas_caja_jornadas_v1';
const CLAVE_MOVS_LOCAL = 'vermas_caja_movimientos_v1';
const CLAVE_PROVEEDORES_LOCAL = 'vermas_proveedores_lab_v1';

function leerLocal(clave, respaldo = []) {
  try {
    const raw = window.localStorage.getItem(clave);
    return raw ? JSON.parse(raw) : respaldo;
  } catch {
    return respaldo;
  }
}

function guardarLocal(clave, valor) {
  try {
    window.localStorage.setItem(clave, JSON.stringify(valor));
  } catch {
    // Ignorar error de cuota en almacenamiento local
  }
}

export function calcularEsMenorEdad(fechaNacimiento) {
  if (!fechaNacimiento) return false;
  const hoy = new Date();
  const nac = new Date(`${fechaNacimiento}T00:00:00`);
  if (Number.isNaN(nac.getTime())) return false;
  let edad = hoy.getFullYear() - nac.getFullYear();
  const mes = hoy.getMonth() - nac.getMonth();
  if (mes < 0 || (mes === 0 && hoy.getDate() < nac.getDate())) {
    edad -= 1;
  }
  return edad < 18;
}

export function fechaLocalEcuadorISO(fecha = new Date()) {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Guayaquil',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(fecha);
  const mapa = Object.fromEntries(partes.map((p) => [p.type, p.value]));
  return `${mapa.year}-${mapa.month}-${mapa.day}`;
}

export async function obtenerJornadaAbierta() {
  const hoy = fechaLocalEcuadorISO();
  try {
    const { data, error } = await supabase
      .from('caja_jornadas')
      .select('*')
      .eq('estado', 'abierta')
      .order('abierta_en', { ascending: true })
      .limit(1);

    if (!error && Array.isArray(data)) {
      const jornada = data[0] || null;
      return {
        jornada,
        esDiaAnterior: Boolean(jornada && jornada.fecha && jornada.fecha < hoy),
      };
    }
  } catch {
    // Respaldo offline
  }
  const locales = leerLocal(CLAVE_CAJA_LOCAL, []);
  const abierta = locales.find((j) => j.estado === 'abierta') || null;
  return {
    jornada: abierta,
    esDiaAnterior: Boolean(abierta && abierta.fecha && abierta.fecha < hoy),
  };
}

export async function listarJornadasCaja(limite = 30) {
  try {
    const { data, error } = await supabase
      .from('caja_jornadas')
      .select('*')
      .order('fecha', { ascending: false })
      .order('abierta_en', { ascending: false })
      .limit(limite);

    if (!error && Array.isArray(data)) {
      guardarLocal(CLAVE_CAJA_LOCAL, data);
      return data;
    }
  } catch {
    // Respaldo offline
  }
  return leerLocal(CLAVE_CAJA_LOCAL, []);
}

export async function listarMovimientosJornada(jornadaId) {
  if (!jornadaId) return [];
  try {
    const { data, error } = await supabase
      .from('caja_movimientos')
      .select('*')
      .eq('jornada_id', jornadaId)
      .order('creado_en', { ascending: false });

    if (!error && Array.isArray(data)) {
      return data;
    }
  } catch {
    // Respaldo offline
  }
  const todos = leerLocal(CLAVE_MOVS_LOCAL, []);
  return todos.filter((m) => m.jornada_id === jornadaId);
}

export async function abrirCajaRemota({ fecha, montoInicial, abiertaPor, observaciones }) {
  const fechaSegura = fecha || fechaLocalEcuadorISO();
  const { data, error } = await supabase.rpc('abrir_jornada_caja', {
    p_fecha: fechaSegura,
    p_monto_inicial: Number(montoInicial || 0),
    p_abierta_por: abiertaPor || null,
    p_observaciones: observaciones || null,
  });
  if (error) throw error;
  return data;
}

export async function registrarMovimientoCajaRemoto({
  jornadaId,
  tipo,
  metodoPago,
  concepto,
  monto,
  referencia,
  registradoPor,
}) {
  const { data, error } = await supabase.rpc('registrar_movimiento_caja', {
    p_jornada_id: jornadaId,
    p_tipo: tipo,
    p_metodo_pago: metodoPago || 'efectivo',
    p_concepto: concepto,
    p_monto: Number(monto || 0),
    p_referencia: referencia || null,
    p_registrado_por: registradoPor || null,
  });
  if (error) throw error;
  return data;
}

export async function cerrarCajaRemota({
  jornadaId,
  saldoContado,
  desgloseMetodos,
  observaciones,
  cerradaPor,
}) {
  const { data, error } = await supabase.rpc('cerrar_jornada_caja', {
    p_jornada_id: jornadaId,
    p_saldo_contado: Number(saldoContado || 0),
    p_desglose_metodos: desgloseMetodos || {},
    p_observaciones: observaciones || null,
    p_cerrada_por: cerradaPor || null,
  });
  if (error) throw error;
  return data;
}

export async function listarProveedoresLaboratorio() {
  try {
    const { data, error } = await supabase
      .from('proveedores_laboratorio')
      .select('*')
      .order('nombre', { ascending: true });

    if (!error && Array.isArray(data)) {
      guardarLocal(CLAVE_PROVEEDORES_LOCAL, data);
      return data;
    }
  } catch {
    // Respaldo offline
  }
  return leerLocal(CLAVE_PROVEEDORES_LOCAL, []);
}

export async function guardarProveedorLaboratorioRemoto(proveedor) {
  const { data, error } = await supabase.rpc('guardar_proveedor_laboratorio', {
    p_id: proveedor.id || null,
    p_nombre: proveedor.nombre || '',
    p_contacto: proveedor.contacto || null,
    p_telefono: proveedor.telefono || null,
    p_whatsapp: proveedor.whatsapp || null,
    p_correo: proveedor.correo || null,
    p_tiempo_entrega_dias: Number(proveedor.tiempo_entrega_dias || 5),
    p_notas: proveedor.notas || null,
    p_activo: proveedor.activo !== false,
  });
  if (error) throw error;
  return data;
}

export async function guardarTutorYAntecedentesPaciente({
  pacienteId,
  esMenor,
  tutorNombre,
  tutorParentesco,
  tutorTelefono,
  tutorCorreo,
  tutorPacienteId,
  datosPediatricos,
  antecedentesEstructurados,
  estadoPaciente,
}) {
  const { data, error } = await supabase.rpc('guardar_datos_tutor_paciente', {
    p_paciente_id: pacienteId,
    p_es_menor: Boolean(esMenor),
    p_tutor_nombre: tutorNombre || null,
    p_tutor_parentesco: tutorParentesco || null,
    p_tutor_telefono: tutorTelefono || null,
    p_tutor_correo: tutorCorreo || null,
    p_tutor_paciente_id: tutorPacienteId || null,
    p_datos_pediatricos: datosPediatricos || {},
    p_antecedentes_estructurados: antecedentesEstructurados || {},
    p_estado_paciente: estadoPaciente || 'activo',
  });
  if (error) throw error;
  return data;
}