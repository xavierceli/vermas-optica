// src/utilidades/pruebasAdicionales.js
// Lógica clínica pura y utilidades para Pruebas Adicionales (VER+ ÓPTICA)
// Sin dependencias externas para mantener el bundle ligero.

export const OPCIONES_BICROMATICA = [
  { valor: 'rojo', etiqueta: 'Más negras en Rojo', interpretacion: 'Falta negativo (o sobra positivo)' },
  { valor: 'igual', etiqueta: 'Igual en ambos', interpretacion: 'Equilibrado / afinado' },
  { valor: 'verde', etiqueta: 'Más negras en Verde', interpretacion: 'Sobra negativo (o falta positivo)' },
];

export const OPCIONES_DESLUMBRAMIENTO = [
  { valor: 'no', etiqueta: 'No', puntaje: 0 },
  { valor: 'a_veces', etiqueta: 'A veces', puntaje: 1 },
  { valor: 'seguido', etiqueta: 'Seguido', puntaje: 2 },
];

export const PREGUNTAS_DESLUMBRAMIENTO = [
  {
    id: 'halos',
    texto: '¿Ve halos o destellos alrededor de las luces?',
  },
  {
    id: 'faros',
    texto: '¿Le deslumbran los faros de los otros autos?',
  },
  {
    id: 'noche',
    texto: '¿Le cuesta manejar o caminar de noche?',
  },
];

export const ESTADOS_TOPOGRAFIA = [
  { valor: 'no_realizada', etiqueta: 'No realizada' },
  { valor: 'normal', etiqueta: 'Normal' },
  { valor: 'astigmatismo_regular', etiqueta: 'Astigmatismo regular' },
  { valor: 'sospecha_queratocono', etiqueta: 'Sospecha de queratocono' },
  { valor: 'queratocono', etiqueta: 'Queratocono confirmado' },
  { valor: 'alterada', etiqueta: 'Otra alteración corneal' },
];

// Fichas estándar aproximadas del Farnsworth D-15 (sRGB + coordenadas de color para cálculo de vectores Vingrys & King-Smith)
export const FICHA_REFERENCIA_D15 = { id: 0, etiqueta: 'Ref', hex: '#3B6F99', u: -21.54, v: -38.39 };

export const FICHAS_D15 = [
  { id: 1, etiqueta: '1', hex: '#3F7A97', u: -23.26, v: -25.56 },
  { id: 2, etiqueta: '2', hex: '#438391', u: -22.41, v: -15.53 },
  { id: 3, etiqueta: '3', hex: '#488A85', u: -23.11, v: -7.45 },
  { id: 4, etiqueta: '4', hex: '#528F74', u: -22.45, v: 1.1 },
  { id: 5, etiqueta: '5', hex: '#639263', u: -21.76, v: 7.35 },
  { id: 6, etiqueta: '6', hex: '#799153', u: -14.08, v: 18.74 },
  { id: 7, etiqueta: '7', hex: '#948B4B', u: -2.72, v: 28.13 },
  { id: 8, etiqueta: '8', hex: '#AE804E', u: 14.84, v: 31.13 },
  { id: 9, etiqueta: '9', hex: '#C2745D', u: 23.87, v: 26.35 },
  { id: 10, etiqueta: '10', hex: '#CA6B70', u: 31.82, v: 14.76 },
  { id: 11, etiqueta: '11', hex: '#C56784', u: 31.42, v: 6.99 },
  { id: 12, etiqueta: '12', hex: '#B46999', u: 29.79, v: 0.1 },
  { id: 13, etiqueta: '13', hex: '#996DA9', u: 26.64, v: -9.38 },
  { id: 14, etiqueta: '14', hex: '#7971B1', u: 22.92, v: -18.65 },
  { id: 15, etiqueta: '15', hex: '#5C73AC', u: 11.2, v: -28.6 },
];

export const MAPA_FICHAS_D15 = {
  [FICHA_REFERENCIA_D15.id]: FICHA_REFERENCIA_D15,
  ...Object.fromEntries(FICHAS_D15.map((f) => [f.id, f])),
};

export function estadoInicialPruebasAdicionales() {
  return {
    bicromatica: { od: '', oi: '', origen: 'manual', fecha: null },
    farnsworthD15: {
      od: null,
      oi: null,
      origen: 'manual',
      fecha: null,
    },
    deslumbramiento: {
      halos: '',
      faros: '',
      noche: '',
      interpretacion: '',
      origen: 'manual',
      fecha: null,
    },
    hertel: {
      base: '',
      od: '',
      oi: '',
      asimetria: null,
      notas: '',
    },
    topografia: {
      estado: 'no_realizada',
      observaciones: '',
    },
  };
}

export function interpretarBicromatica(valor) {
  const encontrado = OPCIONES_BICROMATICA.find((o) => o.valor === valor);
  return encontrado ? encontrado.interpretacion : 'Sin registrar';
}

export function evaluarDeslumbramiento({ halos, faros, noche }) {
  const mapaPuntaje = Object.fromEntries(OPCIONES_DESLUMBRAMIENTO.map((o) => [o.valor, o.puntaje]));
  const respuestas = [halos, faros, noche];
  if (respuestas.every((r) => !r)) {
    return { puntaje: null, nivel: 'sin_datos', interpretacion: 'Sin registrar' };
  }

  const puntaje = respuestas.reduce((acc, r) => acc + (mapaPuntaje[r] ?? 0), 0);
  if (puntaje <= 1) {
    return {
      puntaje,
      nivel: 'normal',
      interpretacion: 'Sin molestia significativa al deslumbramiento ni visión nocturna.',
    };
  }
  if (puntaje <= 3) {
    return {
      puntaje,
      nivel: 'leve',
      interpretacion: 'Molestia leve a moderada: considerar tratamiento antirreflejante (AR).',
    };
  }
  return {
    puntaje,
    nivel: 'marcada',
    interpretacion: 'Molestia marcada: antirreflejante; valorar cristalino y superficie ocular.',
  };
}

export function calcularHertel(od, oi) {
  const nOd = parseFloat(od);
  const nOi = parseFloat(oi);
  if (Number.isNaN(nOd) || Number.isNaN(nOi)) {
    return { asimetria: null, alerta: false, texto: 'Sin calcular' };
  }
  const asimetria = Number(Math.abs(nOd - nOi).toFixed(1));
  const alerta = asimetria >= 2;
  return {
    asimetria,
    alerta,
    texto: alerta ? `Asimetría de ${asimetria} mm` : 'Dentro de lo normal',
  };
}

/**
 * Calcula las métricas clínicas del test Farnsworth D-15 (método simplificado Vingrys & King-Smith):
 * - cruces: número de saltos con diferencia > 2 entre fichas adyacentes
 * - angulo: eje de confusión aproximado en grados
 * - cIndex: índice de confusión (C-index; ~1.0 normal, >1.6 alteración)
 * - sIndex: índice de selectividad (S-index)
 */
export function calcularResultadoFarnsworthD15(ordenIds) {
  const secuencia = [0, ...(Array.isArray(ordenIds) ? ordenIds : [])]
    .map((id) => Number(id))
    .filter((id) => MAPA_FICHAS_D15[id]);

  if (secuencia.length < 16) {
    return null;
  }

  let cruces = 0;
  let sumDu2 = 0;
  let sumDv2 = 0;
  let sumDuDv = 0;

  for (let i = 1; i < secuencia.length; i += 1) {
    const prevId = secuencia[i - 1];
    const currId = secuencia[i];
    if (Math.abs(currId - prevId) > 2) {
      cruces += 1;
    }

    const p1 = MAPA_FICHAS_D15[prevId];
    const p2 = MAPA_FICHAS_D15[currId];
    const du = p2.u - p1.u;
    const dv = p2.v - p1.v;

    sumDu2 += du * du;
    sumDv2 += dv * dv;
    sumDuDv += du * dv;
  }

  // Eje principal de la matriz de covarianza de los vectores de diferencia
  const traza = sumDu2 + sumDv2;
  const diff = sumDu2 - sumDv2;
  const raiz = Math.sqrt(diff * diff + 4 * sumDuDv * sumDuDv);
  const lambdaMax = Math.max(0.0001, (traza + raiz) / 2);
  const lambdaMin = Math.max(0.0001, (traza - raiz) / 2);

  let angulo = (0.5 * Math.atan2(2 * sumDuDv, diff)) * (180 / Math.PI);
  if (angulo < 0) angulo += 180;

  const majRad = Math.sqrt(lambdaMax / 15);
  const minRad = Math.sqrt(lambdaMin / 15);

  // Referencia aproximada del orden normal (1..15)
  const C_NORMAL = 9.2;
  const cIndex = Number((majRad / C_NORMAL).toFixed(2));
  const sIndex = Number((majRad / minRad).toFixed(2));

  let clasificacion = 'normal';
  let etiqueta = 'Normal';

  if (cruces === 0 && cIndex < 1.6) {
    clasificacion = 'normal';
    etiqueta = 'Normal';
  } else if (cruces <= 1 && cIndex < 1.7) {
    clasificacion = 'errores_menores';
    etiqueta = 'Errores menores';
  } else if (sIndex >= 1.65) {
    if (angulo >= 0 && angulo < 22) {
      clasificacion = 'protan';
      etiqueta = 'Eje Protán';
    } else if (angulo >= 135 && angulo <= 180) {
      clasificacion = 'deutan';
      etiqueta = 'Eje Deután';
    } else if (angulo >= 60 && angulo < 115) {
      clasificacion = 'tritan';
      etiqueta = 'Eje Tritán';
    } else {
      clasificacion = 'inespecifico';
      etiqueta = 'Inespecífico';
    }
  } else {
    clasificacion = 'inespecifico';
    etiqueta = cIndex >= 2.5 ? 'Inespecífico moderado' : 'Inespecífico leve';
  }

  return {
    orden: secuencia.slice(1),
    cruces,
    angulo: Number(angulo.toFixed(1)),
    cIndex,
    sIndex,
    clasificacion,
    etiqueta,
  };
}

export function hablarTexto(texto) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(texto);
    utterance.lang = 'es-EC';
    utterance.rate = 0.95;
    window.speechSynthesis.speak(utterance);
  } catch {
    // Ignorar si el navegador bloquea síntesis de voz
  }
}

export function generarTextoWhatsAppPrueba({ tipoPrueba, pacienteNombre, pruebasAdicionales, fecha }) {
  const nombre = pacienteNombre || 'Paciente';
  const fechaTexto = fecha || new Date().toLocaleDateString('es-EC');
  const p = pruebasAdicionales || {};

  if (tipoPrueba === 'bicromatica') {
    const b = p.bicromatica || {};
    return [
      `*VER+ ÓPTICA — Informe de Prueba Bicromática*`,
      `Paciente: ${nombre}`,
      `Fecha: ${fechaTexto}`,
      `• OD: ${interpretarBicromatica(b.od)}`,
      `• OI: ${interpretarBicromatica(b.oi)}`,
    ].join('\n');
  }

  if (tipoPrueba === 'farnsworthD15') {
    const f = p.farnsworthD15 || {};
    const lineaOjo = (ojo, data) =>
      data
        ? `• ${ojo}: ${data.etiqueta} (${data.cruces} cruces, ángulo ${data.angulo}°, C-I ${data.cIndex})`
        : `• ${ojo}: Sin registrar`;
    return [
      `*VER+ ÓPTICA — Informe Farnsworth D-15 (Visión del color)*`,
      `Paciente: ${nombre}`,
      `Fecha: ${fechaTexto}`,
      lineaOjo('OD', f.od),
      lineaOjo('OI', f.oi),
      `_Nota: Prueba en pantalla orientativa; si hay alteración, confirmar con fichas físicas._`,
    ].join('\n');
  }

  if (tipoPrueba === 'deslumbramiento') {
    const d = p.deslumbramiento || {};
    const evalD = evaluarDeslumbramiento(d);
    return [
      `*VER+ ÓPTICA — Deslumbramiento y Visión Nocturna*`,
      `Paciente: ${nombre}`,
      `Fecha: ${fechaTexto}`,
      `• Resultado: ${evalD.interpretacion}`,
    ].join('\n');
  }

  if (tipoPrueba === 'hertel') {
    const h = p.hertel || {};
    const calc = calcularHertel(h.od, h.oi);
    return [
      `*VER+ ÓPTICA — Exoftalmometría (Hertel)*`,
      `Paciente: ${nombre}`,
      `Fecha: ${fechaTexto}`,
      `• Base: ${h.base || '-'} mm | OD: ${h.od || '-'} mm | OI: ${h.oi || '-'} mm`,
      `• Evaluación: ${calc.texto}`,
    ].join('\n');
  }

  return `*VER+ ÓPTICA — Informe Clínico*\nPaciente: ${nombre}\nFecha: ${fechaTexto}`;
}