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
  { jaeger: 'J1+', metrica: '0.37M', m: 0.37, snellen40: '20/18.5', decimal40: '1.00', logmar40: '0.00' },
  { jaeger: 'J1', metrica: '0.40M', m: 0.4, snellen40: '20/20', decimal40: '1.00', logmar40: '0.00' },
  { jaeger: 'J1', metrica: '0.50M', m: 0.5, snellen40: '20/25', decimal40: '0.80', logmar40: '0.10' },
  { jaeger: 'J2', metrica: '0.63M', m: 0.63, snellen40: '20/32', decimal40: '0.63', logmar40: '0.20' },
  { jaeger: 'J3', metrica: '0.75M', m: 0.75, snellen40: '20/38', decimal40: '0.53', logmar40: '0.27' },
  { jaeger: 'J4', metrica: '0.80M', m: 0.8, snellen40: '20/40', decimal40: '0.50', logmar40: '0.30' },
  { jaeger: 'J5', metrica: '1.00M', m: 1.0, snellen40: '20/50', decimal40: '0.40', logmar40: '0.40' },
  { jaeger: 'J6', metrica: '1.00M', m: 1.0, snellen40: '20/50', decimal40: '0.40', logmar40: '0.40' },
  { jaeger: 'J7', metrica: '1.25M', m: 1.25, snellen40: '20/63', decimal40: '0.32', logmar40: '0.50' },
  { jaeger: 'J8', metrica: '1.50M', m: 1.5, snellen40: '20/75', decimal40: '0.27', logmar40: '0.57' },
  { jaeger: 'J9', metrica: '1.60M', m: 1.6, snellen40: '20/80', decimal40: '0.25', logmar40: '0.60' },
  { jaeger: 'J10', metrica: '2.00M', m: 2.0, snellen40: '20/100', decimal40: '0.20', logmar40: '0.70' },
  { jaeger: 'J11', metrica: '2.25M', m: 2.25, snellen40: '20/112', decimal40: '0.18', logmar40: '0.75' },
  { jaeger: 'J12', metrica: '2.50M', m: 2.5, snellen40: '20/125', decimal40: '0.16', logmar40: '0.80' },
  { jaeger: 'J13', metrica: '3.20M', m: 3.2, snellen40: '20/160', decimal40: '0.13', logmar40: '0.90' },
  { jaeger: 'J14', metrica: '4.00M', m: 4.0, snellen40: '20/200', decimal40: '0.10', logmar40: '1.00' },
];

export const FRASES_CARTILLA_MNREAD = [
  {
    id: '4M',
    m: 4.0,
    jaeger: 'J14',
    metrica: '4.00M',
    texto: 'El perro de mi vecino duerme junto a la puerta principal',
  },
  {
    id: '3.2M',
    m: 3.2,
    jaeger: 'J13',
    metrica: '3.20M',
    texto: 'Mi abuelo lee el periódico en su sillón después de desayunar',
  },
  {
    id: '2.5M',
    m: 2.5,
    jaeger: 'J12',
    metrica: '2.50M',
    texto: 'El autobús llega a la plaza central cada mañana muy temprano',
  },
  {
    id: '2M',
    m: 2.0,
    jaeger: 'J10',
    metrica: '2.00M',
    texto: 'Los niños juegan en el parque cuando cae el sol temprano',
  },
  {
    id: '1.6M',
    m: 1.6,
    jaeger: 'J9',
    metrica: '1.60M',
    texto: 'Los turistas toman fotos del río desde el puente más viejo',
  },
  {
    id: '1.25M',
    m: 1.25,
    jaeger: 'J7',
    metrica: '1.25M',
    texto: 'Mi primo aprendió a nadar este verano en la playa grande',
  },
  {
    id: '1M',
    m: 1.0,
    jaeger: 'J5',
    metrica: '1.00M',
    texto: 'Cada mañana preparamos café caliente antes de abrir la tienda',
  },
  {
    id: '0.8M',
    m: 0.8,
    jaeger: 'J4',
    metrica: '0.80M',
    texto: 'La lectura diaria mejora la memoria y cuida nuestra visión',
  },
  {
    id: '0.63M',
    m: 0.63,
    jaeger: 'J2',
    metrica: '0.63M',
    texto: 'Un buen descanso nocturno ayuda a trabajar sin fatiga visual',
  },
  {
    id: '0.5M',
    m: 0.5,
    jaeger: 'J1',
    metrica: '0.50M',
    texto: 'Es importante revisar los ojos cada año con un especialista',
  },
];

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
      snellen: '20/20',
      decimal: '1.00',
      logmar: '0.00',
      jaeger: 'J1',
      metrica: '0.40M',
      alturaMm: 0.58,
    };
  }

  const decimalNum = distMetros / tamM;
  const denomSnellen = Math.max(10, Math.round(20 / decimalNum));
  const logmarNum = Math.log10(tamM / distMetros);

  const entrada =
    ESCALA_CERCA_JAEGER.reduce((mejor, actual) => {
      if (!mejor) return actual;
      return Math.abs(actual.m - tamM) < Math.abs(mejor.m - tamM) ? actual : mejor;
    }, null) || ESCALA_CERCA_JAEGER[1];

  return {
    snellen: `20/${denomSnellen}`,
    decimal: decimalNum.toFixed(2),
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
  if (!Number.isNaN(numDirecto) && numDirecto > 0 && numDirecto <= 2.5) {
    if (formato === 'decimal') return numDirecto.toFixed(2);
    if (formato === 'snellen') return `20/${Math.round(20 / numDirecto)}`;
    if (formato === 'logmar') return formatearLogmar(-Math.log10(numDirecto));
  }

  return limpio;
};

export const formatearAVCerca = (valor, formato = 'jaeger', distanciaCm = 40) => {
  const limpio = safeString(valor).trim();
  if (!limpio) return '';

  const jMatch = limpio.match(/^J\s*(\d+\+?)$/i);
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

export const calcularMinimoMNitido = (pxPorMm = 4.2, distanciaCm = 40) => {
  const minAlturaMm = 5 / Math.max(2, Number(pxPorMm) || 4.2);
  const mBruto = minAlturaMm / 1.454;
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
  const dioptrias = (1 / distMetros) * (mCrit / 1.0 - 1);
  const redondeado = Math.max(0.25, Math.round(dioptrias * 4) / 4);
  return `+${redondeado.toFixed(2)} D`;
};

export const calcularPalabrasEstandar = (texto) => {
  const chars = safeString(texto).trim().length;
  return Math.max(1, chars / 6);
};