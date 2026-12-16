import { safeString } from '../utilidades.js';

export const ESCALA_LEJOS_ISO = [
  { snellen: '20/10', snellen6: '6/3', decimal: '2.00', logmar: '-0.30', mar: 0.5 },
  { snellen: '20/12.5', snellen6: '6/3.8', decimal: '1.60', logmar: '-0.20', mar: 0.63 },
  { snellen: '20/16', snellen6: '6/4.8', decimal: '1.25', logmar: '-0.10', mar: 0.8 },
  { snellen: '20/20', snellen6: '6/6', decimal: '1.00', logmar: '0.00', mar: 1.0 },
  { snellen: '20/25', snellen6: '6/7.5', decimal: '0.80', logmar: '0.10', mar: 1.25 },
  { snellen: '20/30', snellen6: '6/9', decimal: '0.67', logmar: '0.18', mar: 1.5 },
  { snellen: '20/32', snellen6: '6/9.5', decimal: '0.63', logmar: '0.20', mar: 1.58 },
  { snellen: '20/40', snellen6: '6/12', decimal: '0.50', logmar: '0.30', mar: 2.0 },
  { snellen: '20/50', snellen6: '6/15', decimal: '0.40', logmar: '0.40', mar: 2.51 },
  { snellen: '20/60', snellen6: '6/18', decimal: '0.33', logmar: '0.48', mar: 3.0 },
  { snellen: '20/63', snellen6: '6/19', decimal: '0.32', logmar: '0.50', mar: 3.16 },
  { snellen: '20/80', snellen6: '6/24', decimal: '0.25', logmar: '0.60', mar: 3.98 },
  { snellen: '20/100', snellen6: '6/30', decimal: '0.20', logmar: '0.70', mar: 5.01 },
  { snellen: '20/125', snellen6: '6/38', decimal: '0.16', logmar: '0.80', mar: 6.31 },
  { snellen: '20/160', snellen6: '6/48', decimal: '0.13', logmar: '0.90', mar: 7.94 },
  { snellen: '20/200', snellen6: '6/60', decimal: '0.10', logmar: '1.00', mar: 10.0 },
  { snellen: '20/250', snellen6: '6/75', decimal: '0.08', logmar: '1.10', mar: 12.59 },
  { snellen: '20/320', snellen6: '6/95', decimal: '0.06', logmar: '1.20', mar: 15.85 },
  { snellen: '20/400', snellen6: '6/120', decimal: '0.05', logmar: '1.30', mar: 19.95 },
];

export const ESCALA_CERCA_JAEGER = [
  { jaeger: 'J1+', metrica: '0.37M', m: 0.37, snellen40: '20/18.5', decimal40: '1.00', logmar40: '0.00', add40: null },
  { jaeger: 'J1', metrica: '0.40M', m: 0.4, snellen40: '20/20', decimal40: '1.00', logmar40: '0.00', add40: null },
  { jaeger: 'J1', metrica: '0.50M', m: 0.5, snellen40: '20/25', decimal40: '0.80', logmar40: '0.10', add40: null },
  { jaeger: 'J2', metrica: '0.63M', m: 0.63, snellen40: '20/32', decimal40: '0.63', logmar40: '0.20', add40: null },
  { jaeger: 'J3', metrica: '0.75M', m: 0.75, snellen40: '20/38', decimal40: '0.53', logmar40: '0.27', add40: null },
  { jaeger: 'J4', metrica: '0.80M', m: 0.8, snellen40: '20/40', decimal40: '0.50', logmar40: '0.30', add40: null },
  { jaeger: 'J5', metrica: '1.00M', m: 1.0, snellen40: '20/50', decimal40: '0.40', logmar40: '0.40', add40: 2.5 },
  { jaeger: 'J6', metrica: '1.00M', m: 1.0, snellen40: '20/50', decimal40: '0.40', logmar40: '0.40', add40: 2.5 },
  { jaeger: 'J7', metrica: '1.25M', m: 1.25, snellen40: '20/63', decimal40: '0.32', logmar40: '0.50', add40: 3.0 },
  { jaeger: 'J8', metrica: '1.50M', m: 1.5, snellen40: '20/75', decimal40: '0.27', logmar40: '0.57', add40: 3.75 },
  { jaeger: 'J9', metrica: '1.60M', m: 1.6, snellen40: '20/80', decimal40: '0.25', logmar40: '0.60', add40: 4.0 },
  { jaeger: 'J9', metrica: '1.75M', m: 1.75, snellen40: '20/88', decimal40: '0.23', logmar40: '0.64', add40: 4.5 },
  { jaeger: 'J10', metrica: '2.00M', m: 2.0, snellen40: '20/100', decimal40: '0.20', logmar40: '0.70', add40: 5.0 },
  { jaeger: 'J11', metrica: '2.25M', m: 2.25, snellen40: '20/112', decimal40: '0.18', logmar40: '0.75', add40: 5.5 },
  { jaeger: 'J12', metrica: '2.50M', m: 2.5, snellen40: '20/125', decimal40: '0.16', logmar40: '0.80', add40: 6.0 },
  { jaeger: 'J13', metrica: '3.20M', m: 3.2, snellen40: '20/160', decimal40: '0.13', logmar40: '0.90', add40: 8.0 },
  { jaeger: 'J14', metrica: '4.00M', m: 4.0, snellen40: '20/200', decimal40: '0.10', logmar40: '1.00', add40: 10.0 },
];

export const VARIANTES_CARTILLA_MNREAD = [
  // Texto 1 (Original)
  [
    {
      id: '4M',
      m: 4.0,
      jaeger: 'J14',
      metrica: '4.00M',
      sloan: 'K C R H N',
      texto: 'El perro de mi vecino duerme junto a la puerta principal.',
    },
    {
      id: '2M',
      m: 2.0,
      jaeger: 'J10',
      metrica: '2.00M',
      sloan: 'R H S O N',
      texto: 'Mi abuelo era el cortador de un sastre. Su trabajo era cortar la tela utilizada en una fábrica.',
    },
    {
      id: '1.75M',
      m: 1.75,
      jaeger: 'J9',
      metrica: '1.75M',
      sloan: 'P E D F C',
      texto: 'Selvas hay allí donde jamás el hombre marcó su huella. Aquello es un campo inmenso para el poeta.',
    },
    {
      id: '1.50M',
      m: 1.5,
      jaeger: 'J8',
      metrica: '1.50M',
      sloan: 'T O Z L P',
      texto: 'De estas interminables bóvedas penden hermosas plantas que vienen a ser las arañas de este santuario.',
    },
    {
      id: '1.25M',
      m: 1.25,
      jaeger: 'J7',
      metrica: '1.25M',
      sloan: 'H N K C D',
      texto: 'Mi abuelo cortaba todas las capas de tela utilizando el patrón para saber la forma adecuada.',
    },
    {
      id: '1M',
      m: 1.0,
      jaeger: 'J5',
      metrica: '1.00M',
      sloan: 'N D V K O',
      texto: 'Cada pieza se convertía en una parte de un traje o un abrigo. Luego cosían todas las piezas juntas.',
    },
    {
      id: '0.75M',
      m: 0.75,
      jaeger: 'J3',
      metrica: '0.75M',
      sloan: 'F D P L T',
      texto: 'Las palmeras se levantan a alturas tan grandes como las de las más altas torres de las grandes ciudades.',
    },
    {
      id: '0.50M',
      m: 0.5,
      jaeger: 'J1',
      metrica: '0.50M',
      sloan: 'C Z H V S',
      texto: 'A veces se dejaban juguetes olvidados y si él no podía encontrar al niño los llevaba a casa.',
    },
  ],
  // Texto 2 (Alternativa B)
  [
    {
      id: '4M',
      m: 4.0,
      jaeger: 'J14',
      metrica: '4.00M',
      sloan: 'D V H Z O',
      texto: 'El barco blanco salió temprano rumbo al puerto del norte.',
    },
    {
      id: '2M',
      m: 2.0,
      jaeger: 'J10',
      metrica: '2.00M',
      sloan: 'N C K P R',
      texto: 'La maestra preparó los libros nuevos antes de abrir el aula para recibir a todos sus alumnos.',
    },
    {
      id: '1.75M',
      m: 1.75,
      jaeger: 'J9',
      metrica: '1.75M',
      sloan: 'S O H L D',
      texto: 'Desde la cima de la colina se observaba todo el valle verde cubierto por la neblina matinal.',
    },
    {
      id: '1.50M',
      m: 1.5,
      jaeger: 'J8',
      metrica: '1.50M',
      sloan: 'F R N E Z',
      texto: 'Los pescadores reparaban sus redes junto a la orilla mientras esperaban que subiera la marea.',
    },
    {
      id: '1.25M',
      m: 1.25,
      jaeger: 'J7',
      metrica: '1.25M',
      sloan: 'K P T C V',
      texto: 'El reloj de la plaza marcaba las siete cuando el panadero sacó la primera bandeja del horno.',
    },
    {
      id: '1M',
      m: 1.0,
      jaeger: 'J5',
      metrica: '1.00M',
      sloan: 'H Z R D S',
      texto: 'Durante el verano los niños corrían por el sendero del bosque buscando piedras brillantes en el río.',
    },
    {
      id: '0.75M',
      m: 0.75,
      jaeger: 'J3',
      metrica: '0.75M',
      sloan: 'O N C E K',
      texto: 'La antigua biblioteca guardaba mapas dibujados a mano que mostraban rutas hacia islas lejanas.',
    },
    {
      id: '0.50M',
      m: 0.5,
      jaeger: 'J1',
      metrica: '0.50M',
      sloan: 'P L V T N',
      texto: 'Al caer la tarde encendieron las luces del jardín y prepararon té caliente para los invitados.',
    },
  ],
  // Texto 3 (Alternativa C)
  [
    {
      id: '4M',
      m: 4.0,
      jaeger: 'J14',
      metrica: '4.00M',
      sloan: 'Z R N D K',
      texto: 'Mi hermana compró flores frescas en el mercado central.',
    },
    {
      id: '2M',
      m: 2.0,
      jaeger: 'J10',
      metrica: '2.00M',
      sloan: 'T H P C O',
      texto: 'El tren cruzaba el puente de piedra cada mañana llevando pasajeros hacia las montañas nevadas.',
    },
    {
      id: '1.75M',
      m: 1.75,
      jaeger: 'J9',
      metrica: '1.75M',
      sloan: 'V D S R N',
      texto: 'En el taller de carpintería el aroma de la madera recién cortada llenaba cada rincón del salón.',
    },
    {
      id: '1.50M',
      m: 1.5,
      jaeger: 'J8',
      metrica: '1.50M',
      sloan: 'C K L O H',
      texto: 'Las aves migratorias descansaban sobre los árboles altos antes de continuar su largo viaje al sur.',
    },
    {
      id: '1.25M',
      m: 1.25,
      jaeger: 'J7',
      metrica: '1.25M',
      sloan: 'E N Z P F',
      texto: 'El pintor mezclaba colores suaves en su paleta para retratar la luz dorada del atardecer.',
    },
    {
      id: '1M',
      m: 1.0,
      jaeger: 'J5',
      metrica: '1.00M',
      sloan: 'D R T K C',
      texto: 'Todas las tardes caminaban juntos por la avenida principal conversando sobre sus próximos viajes.',
    },
    {
      id: '0.75M',
      m: 0.75,
      jaeger: 'J3',
      metrica: '0.75M',
      sloan: 'S H V N O',
      texto: 'El pequeño observatorio permitía mirar los anillos de Saturno con gran claridad en noches despejadas.',
    },
    {
      id: '0.50M',
      m: 0.5,
      jaeger: 'J1',
      metrica: '0.50M',
      sloan: 'K F D R E',
      texto: 'Guardamos las cartas antiguas dentro de una caja de madera tallada junto a las fotografías.',
    },
  ],
  // Texto 4 (Alternativa D)
  [
    {
      id: '4M',
      m: 4.0,
      jaeger: 'J14',
      metrica: '4.00M',
      sloan: 'C O P V H',
      texto: 'La lluvia limpia cayó sobre los tejados durante la noche.',
    },
    {
      id: '2M',
      m: 2.0,
      jaeger: 'J10',
      metrica: '2.00M',
      sloan: 'K D Z N T',
      texto: 'El jardinero podó los rosales del patio y sembró semillas de girasol cerca del muro de ladrillo.',
    },
    {
      id: '1.75M',
      m: 1.75,
      jaeger: 'J9',
      metrica: '1.75M',
      sloan: 'R O C F K',
      texto: 'Los músicos afinaron sus instrumentos en silencio minutos antes de que se abriera el telón rojo.',
    },
    {
      id: '1.50M',
      m: 1.5,
      jaeger: 'J8',
      metrica: '1.50M',
      sloan: 'N V H S D',
      texto: 'El sendero de montaña subía entre pinos centenarios hasta llegar a un mirador frente al lago azul.',
    },
    {
      id: '1.25M',
      m: 1.25,
      jaeger: 'J7',
      metrica: '1.25M',
      sloan: 'P L E R O',
      texto: 'Cada domingo la familia se reunía alrededor de la mesa para compartir recetas tradicionales.',
    },
    {
      id: '1M',
      m: 1.0,
      jaeger: 'J5',
      metrica: '1.00M',
      sloan: 'Z K C N V',
      texto: 'El relojero revisaba con lupa cada engranaje diminuto para devolverle la precisión al reloj antiguo.',
    },
    {
      id: '0.75M',
      m: 0.75,
      jaeger: 'J3',
      metrica: '0.75M',
      sloan: 'D T R H P',
      texto: 'Las olas rompían suavemente contra las rocas mientras las gaviotas volaban sobre la bahía tranquila.',
    },
    {
      id: '0.50M',
      m: 0.5,
      jaeger: 'J1',
      metrica: '0.50M',
      sloan: 'O S N C Z',
      texto: 'Antes de salir revisó su mochila y comprobó que llevara la brújula y el cuaderno de notas.',
    },
  ],
  // Texto 5 (Alternativa E)
  [
    {
      id: '4M',
      m: 4.0,
      jaeger: 'J14',
      metrica: '4.00M',
      sloan: 'N T K S R',
      texto: 'El gato gris duerme tranquilo sobre el sillón de la sala.',
    },
    {
      id: '2M',
      m: 2.0,
      jaeger: 'J10',
      metrica: '2.00M',
      sloan: 'V O D P H',
      texto: 'El arquitecto revisó los planos de la casa nueva para aprovechar mejor la luz natural del día.',
    },
    {
      id: '1.75M',
      m: 1.75,
      jaeger: 'J9',
      metrica: '1.75M',
      sloan: 'C Z N T K',
      texto: 'Los excursionistas armaron su campamento junto al arroyo claro antes de que oscureciera el cielo.',
    },
    {
      id: '1.50M',
      m: 1.5,
      jaeger: 'J8',
      metrica: '1.50M',
      sloan: 'P R E O V',
      texto: 'En la estación antigua los viajeros esperaban el último autobús mientras leían el periódico local.',
    },
    {
      id: '1.25M',
      m: 1.25,
      jaeger: 'J7',
      metrica: '1.25M',
      sloan: 'S D H C N',
      texto: 'La alfarera moldeaba el barro húmedo con paciencia para crear jarrones de formas elegantes.',
    },
    {
      id: '1M',
      m: 1.0,
      jaeger: 'J5',
      metrica: '1.00M',
      sloan: 'K O P Z R',
      texto: 'El faro iluminaba la costa rocosa cada noche guiando con seguridad a los barcos que regresaban.',
    },
    {
      id: '0.75M',
      m: 0.75,
      jaeger: 'J3',
      metrica: '0.75M',
      sloan: 'H N C D T',
      texto: 'Las hojas secas cubrían los caminos del parque anunciando la llegada de los días más frescos.',
    },
    {
      id: '0.50M',
      m: 0.5,
      jaeger: 'J1',
      metrica: '0.50M',
      sloan: 'R V K P O',
      texto: 'Después de terminar su tarea ordenó los lápices de colores y cerró el libro sobre el escritorio.',
    },
  ],
];

export const FRASES_CARTILLA_MNREAD = VARIANTES_CARTILLA_MNREAD[0];

export const obtenerFrasesCartilla = (indiceVariante = 0) => {
  const total = VARIANTES_CARTILLA_MNREAD.length;
  const idx = ((Number(indiceVariante) || 0) % total + total) % total;
  return VARIANTES_CARTILLA_MNREAD[idx];
};

const formatearLogmar = (valor) => {
  if (Number.isNaN(valor)) return '0.00';
  const limpio = Math.abs(valor) < 0.005 ? 0 : valor;
  return limpio.toFixed(2);
};

export const calcularMetricasDesdeM = (m, distanciaCm = 40) => {
  const distMetros = Number(distanciaCm) / 100;
  const tamM = Number(m);
  if (!distMetros || !tamM || distMetros <= 0 || tamM <= 0) {
    return {
      snellen: '20/25',
      snellen6: '6/7.5',
      decimal: '0.80',
      logmar: '0.10',
      jaeger: 'J1',
      metrica: '0.50M',
      alturaMm: 0.73,
    };
  }

  const decimalNum = distMetros / tamM;
  const denomSnellen = Math.max(10, Math.round(20 / decimalNum));
  const denom6 = Number((6 / decimalNum).toFixed(denomSnellen >= 40 ? 0 : 1));
  const logmarNum = Math.log10(tamM / distMetros);

  const entrada =
    ESCALA_CERCA_JAEGER.reduce((mejor, actual) => {
      if (!mejor) return actual;
      return Math.abs(actual.m - tamM) < Math.abs(mejor.m - tamM) ? actual : mejor;
    }, null) || ESCALA_CERCA_JAEGER[2];

  return {
    snellen: `20/${denomSnellen}`,
    snellen6: `6/${denom6}`,
    decimal: decimalNum.toFixed(decimalNum < 0.15 ? 3 : 2),
    logmar: formatearLogmar(logmarNum),
    jaeger: entrada.jaeger,
    metrica: `${tamM.toFixed(tamM % 1 === 0 ? 1 : 2)}M`,
    alturaMm: Number((tamM * 1.454).toFixed(2)),
  };
};

export const formatearAVLejos = (valor, formato = 'snellen') => {
  const limpio = safeString(valor).trim();
  if (!limpio) return '';

  const fraccionMatch = limpio.match(/^(20|6)\s*\/\s*(\d+(?:\.\d+)?)$/i);
  if (fraccionMatch) {
    const num = Number(fraccionMatch[1]);
    const denom = Number(fraccionMatch[2]);
    if (denom > 0) {
      const dec = num / denom;
      if (formato === 'snellen') return `20/${Math.round((denom * 20) / num)}`;
      if (formato === 'decimal') return dec.toFixed(2);
      if (formato === 'logmar') return formatearLogmar(-Math.log10(dec));
    }
  }

  const entrada = ESCALA_LEJOS_ISO.find(
    (item) =>
      item.snellen.toLowerCase() === limpio.toLowerCase() ||
      item.snellen6.toLowerCase() === limpio.toLowerCase() ||
      item.decimal === limpio ||
      item.logmar === limpio
  );

  if (entrada) {
    if (formato === 'snellen') return entrada.snellen;
    if (formato === 'decimal') return entrada.decimal;
    if (formato === 'logmar') return entrada.logmar;
  }

  const numDirecto = parseFloat(limpio);
  if (!Number.isNaN(numDirecto)) {
    if ((limpio.startsWith('-') || limpio === '0' || limpio === '0.00') && numDirecto >= -0.3 && numDirecto <= 1.6) {
      const decDesdeLog = Math.pow(10, -numDirecto);
      if (formato === 'logmar') return formatearLogmar(numDirecto);
      if (formato === 'decimal') return decDesdeLog.toFixed(2);
      if (formato === 'snellen') return `20/${Math.max(10, Math.round(20 / decDesdeLog))}`;
    }
    if (numDirecto > 0 && numDirecto <= 2.5) {
      if (formato === 'decimal') return numDirecto.toFixed(2);
      if (formato === 'snellen') return `20/${Math.max(10, Math.round(20 / numDirecto))}`;
      if (formato === 'logmar') return formatearLogmar(-Math.log10(numDirecto));
    }
  }

  return limpio;
};

export const formatearAVCerca = (valor, formato = 'jaeger', distanciaCm = 40) => {
  const limpio = safeString(valor).trim();
  if (!limpio) return '';

  const jMatch = limpio.match(/^J\s*(\d+\+?)/i);
  if (jMatch) {
    const claveJ = `J${jMatch[1].toUpperCase()}`;
    const encontrada = ESCALA_CERCA_JAEGER.find((e) => e.jaeger === claveJ);
    if (encontrada) {
      const met = calcularMetricasDesdeM(encontrada.m, distanciaCm);
      if (formato === 'jaeger') return `${encontrada.jaeger} (${encontrada.metrica})`;
      if (formato === 'decimal') return met.decimal;
      if (formato === 'logmar') return met.logmar;
      return met.snellen;
    }
  }

  const mMatch = limpio.match(/^(\d+(?:\.\d+)?)\s*M$/i);
  if (mMatch) {
    const valM = parseFloat(mMatch[1]);
    if (valM > 0) {
      const met = calcularMetricasDesdeM(valM, distanciaCm);
      if (formato === 'jaeger') return `${met.jaeger} (${valM}M)`;
      if (formato === 'decimal') return met.decimal;
      if (formato === 'logmar') return met.logmar;
      return met.snellen;
    }
  }

  const fraccionMatch = limpio.match(/^20\s*\/\s*(\d+(?:\.\d+)?)$/i);
  if (fraccionMatch) {
    const denom = Number(fraccionMatch[1]);
    if (denom > 0) {
      const dec = 20 / denom;
      const mEst = Number(distanciaCm) / 100 / dec;
      const met = calcularMetricasDesdeM(mEst, distanciaCm);
      if (formato === 'jaeger') return `${met.jaeger} (${met.metrica})`;
      if (formato === 'decimal') return dec.toFixed(2);
      if (formato === 'logmar') return formatearLogmar(-Math.log10(dec));
      return limpio;
    }
  }

  const numDirecto = parseFloat(limpio);
  if (!Number.isNaN(numDirecto) && numDirecto > 0) {
    const entradaMetrica = ESCALA_CERCA_JAEGER.find((e) => Math.abs(e.m - numDirecto) < 0.02);
    if (entradaMetrica) {
      const met = calcularMetricasDesdeM(entradaMetrica.m, distanciaCm);
      if (formato === 'jaeger') return `${entradaMetrica.jaeger} (${entradaMetrica.metrica})`;
      if (formato === 'decimal') return met.decimal;
      if (formato === 'logmar') return met.logmar;
      return met.snellen;
    }
  }

  return limpio;
};

export const calcularMinimoMNitido = (pxPorMm = 3.78, distanciaCm = 40) => {
  const minAlturaXMm = 4.5 / Math.max(2, Number(pxPorMm) || 3.78);
  const mBruto = minAlturaXMm / 1.454;
  const escalon =
    [...FRASES_CARTILLA_MNREAD].reverse().find((f) => f.m >= mBruto) ||
    FRASES_CARTILLA_MNREAD[FRASES_CARTILLA_MNREAD.length - 1];
  const metricas = calcularMetricasDesdeM(escalon.m, distanciaCm);
  return {
    m: escalon.m,
    id: escalon.id,
    jaeger: escalon.jaeger,
    ...metricas,
  };
};

export const calcularAumentoSugerido = (letraCriticaM, distanciaCm = 40) => {
  const mCrit = Number(letraCriticaM);
  const distMetros = Number(distanciaCm) / 100;
  if (!mCrit || mCrit <= 1.0 || !distMetros) return null;

  if (Math.abs(distanciaCm - 40) < 1) {
    const exactaTabla = ESCALA_CERCA_JAEGER.find((e) => Math.abs(e.m - mCrit) < 0.03 && e.add40);
    if (exactaTabla) return `+${exactaTabla.add40.toFixed(2)} D`;
  }

  const dioptrias = (1 / distMetros) * (mCrit / 1.0);
  const redondeado = Math.max(0.25, Math.round(dioptrias * 4) / 4);
  return `+${redondeado.toFixed(2)} D`;
};

export const calcularPalabrasEstandar = (texto) => {
  const chars = safeString(texto).trim().length;
  return Math.max(1, chars / 6);
};