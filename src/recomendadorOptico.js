// ---------------------------------------------------------------------------
// ASISTENTE OPTICO INTELIGENTE PARA EL PUNTO DE VENTA (POS)
// ---------------------------------------------------------------------------
// Modulo puro (sin navegador ni Supabase) que analiza la refraccion, adicion,
// tipo de montura y notas clinicas del paciente para sugerir en tiempo real:
//   1. Diseno del lente (Progresivo / Monofocal)
//   2. Material e indice de refraccion optimo (1.59 Policarbonato, 1.67, 1.74)
//   3. Tratamientos funcionales (Filtro Azul, Fotocromatico, Antirreflejo)
// ---------------------------------------------------------------------------

const aTexto = v => (v === null || v === undefined ? '' : String(v));
const aNum = v => {
  const limpio = aTexto(v).replace(',', '.').trim();
  if (!limpio) return 0;
  const n = Number(limpio);
  return Number.isFinite(n) ? n : 0;
};

export const generarRecomendacionesOpticas = (pedido = {}) => {
  if (!pedido || typeof pedido !== 'object') return [];

  const tieneRx = [
    pedido.esfera_od, pedido.cilindro_od, pedido.adicion_od,
    pedido.esfera_oi, pedido.cilindro_oi, pedido.adicion_oi
  ].some(v => aTexto(v).trim() !== '');

  const tipoArmazon = aTexto(pedido.tipo_armazon).trim();
  const notas = `${aTexto(pedido.notas_clinicas)} ${aTexto(pedido.antecedentes)}`.toLowerCase();

  if (!tieneRx && !tipoArmazon && !notas.trim()) return [];

  const esfOD = aNum(pedido.esfera_od);
  const cilOD = aNum(pedido.cilindro_od);
  const esfOI = aNum(pedido.esfera_oi);
  const cilOI = aNum(pedido.cilindro_oi);
  const addMax = Math.max(aNum(pedido.adicion_od), aNum(pedido.adicion_oi));

  const maxMeridiano = Math.max(
    Math.abs(esfOD),
    Math.abs(esfOD + cilOD),
    Math.abs(esfOI),
    Math.abs(esfOI + cilOI)
  );
  const maxCil = Math.max(Math.abs(cilOD), Math.abs(cilOI));

  const sugerencias = [];
  const tipoActual = aTexto(pedido.tipo_lente).trim();
  const matActual = aTexto(pedido.material_lente).trim();

  // 1) Diseno optico segun Adicion
  if (addMax >= 0.75) {
    const yaMultifocal = ['Progresivo', 'Bifocal', 'Ocupacional'].includes(tipoActual);
    sugerencias.push({
      id: 'diseno-progresivo',
      categoria: 'Diseño',
      titulo: 'Progresivo Digital',
      razon: `Adición +${addMax.toFixed(2)} D: brinda enfoque continuo lejos-intermedio-cerca sin línea divisoria.`,
      campo: 'tipo_lente',
      valor: 'Progresivo',
      esCheckbox: false,
      aplicado: yaMultifocal
    });
  } else if (tieneRx && !tipoActual) {
    sugerencias.push({
      id: 'diseno-monofocal',
      categoria: 'Diseño',
      titulo: 'Monofocal',
      razon: 'Fórmula sin adición prescrita: corrección monofocal estable en todo el campo visual.',
      campo: 'tipo_lente',
      valor: 'Monofocal',
      esCheckbox: false,
      aplicado: tipoActual === 'Monofocal'
    });
  }

  // 2) Material e indice segun potencia dioptrica y tipo de montura
  const esAireORanurado = tipoArmazon === 'Al Aire' || tipoArmazon === 'Semi al Aire';
  if (maxMeridiano >= 6.0) {
    sugerencias.push({
      id: 'mat-hiperreducido',
      categoria: 'Índice 1.74',
      titulo: 'Hiperreducido',
      razon: `Potencia alta (${maxMeridiano.toFixed(2)} D): reduce hasta un 45% el espesor de borde/centro y el peso.`,
      campo: 'material_lente',
      valor: 'Hiperreducido',
      esCheckbox: false,
      aplicado: matActual === 'Hiperreducido'
    });
  } else if (maxMeridiano >= 3.75 || maxCil >= 2.25) {
    sugerencias.push({
      id: 'mat-reducido',
      categoria: 'Alto Índice',
      titulo: 'Reducido',
      razon: `Medida de ${maxMeridiano.toFixed(2)} D${maxCil >= 2.25 ? ` (Cil ${maxCil.toFixed(2)} D)` : ''}: lente significativamente más estético y delgado.`,
      campo: 'material_lente',
      valor: 'Reducido',
      esCheckbox: false,
      aplicado: matActual === 'Reducido' || matActual === 'Hiperreducido'
    });
  } else if (esAireORanurado || maxMeridiano >= 2.0) {
    sugerencias.push({
      id: 'mat-policarbonato',
      categoria: 'Índice 1.59',
      titulo: 'Policarbonato',
      razon: esAireORanurado
        ? `Montura "${tipoArmazon}": material resistente a impactos que evita astillamientos en ranura o perforación.`
        : `Medida de ${maxMeridiano.toFixed(2)} D: más liviano, delgado y con filtro UV400 integrado.`,
      campo: 'material_lente',
      valor: 'Policarbonato',
      esCheckbox: false,
      aplicado: ['Policarbonato', 'Reducido', 'Hiperreducido'].includes(matActual)
    });
  }

  // 3) Tratamiento segun anamnesis o higiene visual
  if (/pantalla|computador|laptop|oficina|celular|digital|cefalea|fatiga|cansancio|estudiante/.test(notas)) {
    sugerencias.push({
      id: 'trat-filtro-azul',
      categoria: 'Protección Digital',
      titulo: 'Filtro Azul + AR',
      razon: 'Notas clínicas reportan pantallas o fatiga visual: atenúa luz azul-violeta y reflejos.',
      campo: 'tratam_azul',
      valor: 'SI',
      esCheckbox: true,
      aplicado: pedido.tratam_azul === 'SI' || pedido.tratam_ar_azul === 'SI'
    });
  } else if (/sol|exterior|fotofobia|deslumbr|conduc|chofer|campo|uv/.test(notas)) {
    sugerencias.push({
      id: 'trat-fotocromatico',
      categoria: 'Adaptativo UV',
      titulo: 'Fotocromático',
      razon: 'Sensibilidad solar o exposición exterior en expediente: oscurece automáticamente al sol.',
      campo: 'tratam_foto',
      valor: 'SI',
      esCheckbox: true,
      aplicado: pedido.tratam_foto === 'SI' || pedido.tratam_trans === 'SI'
    });
  } else if (tieneRx) {
    const tieneAlgunAR = pedido.tratam_ar === 'SI' || pedido.tratam_ar_azul === 'SI' || pedido.tratam_azul === 'SI';
    sugerencias.push({
      id: 'trat-ar-azul',
      categoria: 'Transparencia',
      titulo: 'Antirreflejo Azul',
      razon: 'Mejora la nitidez óptica, reduce halos nocturnos al conducir y descansa la vista en interiores.',
      campo: 'tratam_ar_azul',
      valor: 'SI',
      esCheckbox: true,
      aplicado: tieneAlgunAR
    });
  }

  return sugerencias;
};
