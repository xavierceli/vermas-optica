import { supabase } from '../supabaseClient';

const CLAVE_MONTAJE_LOCAL = 'vermas_ordenes_montaje_v1';
const CLAVE_PRUEBAS_LOCAL = 'vermas_pruebas_digitales_v1';

function leerMapaLocal(clave, respaldo = {}) {
  try {
    const raw = window.localStorage.getItem(clave);
    return raw ? JSON.parse(raw) : respaldo;
  } catch {
    return respaldo;
  }
}

function guardarMapaLocal(clave, valor) {
  try {
    window.localStorage.setItem(clave, JSON.stringify(valor));
  } catch {
    // Silencioso
  }
}

export async function obtenerMapaMontajeOrdenes() {
  const local = leerMapaLocal(CLAVE_MONTAJE_LOCAL, {});
  try {
    const { data, error } = await supabase.from('ordenes_montaje_detalle').select('*');
    if (!error && Array.isArray(data)) {
      const combinado = { ...local };
      for (const row of data) {
        if (row?.pedido_id) {
          combinado[row.pedido_id] = row;
        }
      }
      guardarMapaLocal(CLAVE_MONTAJE_LOCAL, combinado);
      return combinado;
    }
  } catch {
    // Respaldo offline
  }
  return local;
}

export async function guardarMontajeOrdenRemoto(detalle) {
  const local = leerMapaLocal(CLAVE_MONTAJE_LOCAL, {});
  const actualizado = { ...local, [detalle.pedido_id]: detalle };
  guardarMapaLocal(CLAVE_MONTAJE_LOCAL, actualizado);

  const { data, error } = await supabase.rpc('guardar_detalle_montaje_orden', {
    p_pedido_id: detalle.pedido_id,
    p_laboratorio_nombre: detalle.laboratorio_nombre || 'Laboratorio Interno',
    p_vision_tipo: detalle.vision_tipo || 'Visión lejana',
    p_horizontal_mm: detalle.horizontal_mm || null,
    p_vertical_mm: detalle.vertical_mm || null,
    p_puente_mm: detalle.puente_mm || null,
    p_diagonal_mm: detalle.diagonal_mm || null,
    p_altura_pupilar_mm: detalle.altura_pupilar_mm || null,
    p_distancia_vertice_mm: detalle.distancia_vertice_mm || null,
    p_angulo_pantoscopico: detalle.angulo_pantoscopico || null,
    p_angulo_panoramico: detalle.angulo_panoramico || null,
    p_tinte_color: detalle.tinte_color || null,
    p_fecha_entrega_sugerida: detalle.fecha_entrega_sugerida || null,
    p_folio_verificado: Boolean(detalle.folio_verificado),
  });
  if (error) throw error;
  return data;
}

export async function guardarResultadoPruebaDigital(registro) {
  const actuales = leerMapaLocal(CLAVE_PRUEBAS_LOCAL, []);
  const itemLocal = {
    id: `local-${Date.now()}`,
    ...registro,
    creado_en: new Date().toISOString(),
  };
  guardarMapaLocal(CLAVE_PRUEBAS_LOCAL, [itemLocal, ...actuales].slice(0, 100));

  const { data, error } = await supabase.rpc('guardar_prueba_visual_digital', {
    p_paciente_id: registro.paciente_id || null,
    p_paciente_nombre: registro.paciente_nombre || 'Paciente',
    p_tipo_prueba: registro.tipo_prueba || 'General',
    p_ojo: registro.ojo || 'AO',
    p_resultado_resumen: registro.resultado_resumen || '',
    p_detalle_json: registro.detalle_json || {},
  });
  if (error) throw error;
  return data;
}

export async function listarPruebasDigitalesGuardadas(limite = 30) {
  const locales = leerMapaLocal(CLAVE_PRUEBAS_LOCAL, []);
  try {
    const { data, error } = await supabase
      .from('pruebas_visuales_digitales')
      .select('*')
      .order('creado_en', { ascending: false })
      .limit(limite);
    if (!error && Array.isArray(data) && data.length > 0) {
      return data;
    }
  } catch {
    // Respaldo offline
  }
  return Array.isArray(locales) ? locales : [];
}