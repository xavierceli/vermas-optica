import { safeString } from '../utilidades.js';

export const STORAGE_PANTALLAS_CALIBRADAS = 'vermas_pantallas_calibradas_v1';
export const STORAGE_PANTALLA_ACTIVA_ID = 'vermas_pantalla_activa_id_v1';
export const STORAGE_CALIBRACION_PX_MM = 'vermas_calibracion_px_mm';

export const TARJETA_ISO_ANCHO_MM = 85.6;
export const TARJETA_ISO_ALTO_MM = 53.98;
export const REGLA_VERIFICACION_MM = 100; // 10 cm
export const PX_POR_MM_CSS_DEFECTO = 96 / 25.4; // ~3.7795 px/mm

export const PARCHES_GRISES_CONTRASTE = [
  { id: '32', porcentaje: 32, hex: '#adadad' },
  { id: '16', porcentaje: 16, hex: '#d6d6d6' },
  { id: '8', porcentaje: 8, hex: '#ebebeb' },
  { id: '4', porcentaje: 4, hex: '#f5f5f5' },
  { id: '2', porcentaje: 2, hex: '#fafafa' },
  { id: '1', porcentaje: 1, hex: '#fcfcfc' },
];

export const huellaEntornoPantalla = () => {
  if (typeof window === 'undefined') return '1920x1080@1';
  const w = window.screen?.width || window.innerWidth || 1920;
  const h = window.screen?.height || window.innerHeight || 1080;
  const dpr = Number((window.devicePixelRatio || 1).toFixed(2));
  return `${w}x${h}@${dpr}`;
};

export const leerPantallasCalibradas = () => {
  try {
    const raw = localStorage.getItem(STORAGE_PANTALLAS_CALIBRADAS);
    const parsed = raw ? JSON.parse(raw) : [];
    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
  } catch {
    /* fallback si localStorage no está disponible */
  }
  return [
    {
      id: 'estacion_principal',
      nombre: 'Pantalla principal',
      pxPorMm: Number(PX_POR_MM_CSS_DEFECTO.toFixed(2)),
      ajusteFinoTipografico: 100,
      distanciaCm: 400,
      conEspejo: false,
      umbralGrisPorcentaje: 2,
      huella: huellaEntornoPantalla(),
      actualizadaEn: new Date().toISOString(),
    },
  ];
};

export const guardarPantallasCalibradas = (lista) => {
  try {
    localStorage.setItem(STORAGE_PANTALLAS_CALIBRADAS, JSON.stringify(lista));
  } catch {
    /* silencioso */
  }
};

export const obtenerPantallaActiva = () => {
  const lista = leerPantallasCalibradas();
  let activaId = '';
  try {
    activaId = safeString(localStorage.getItem(STORAGE_PANTALLA_ACTIVA_ID)).trim();
  } catch {
    /* silencioso */
  }
  const encontrada = lista.find((p) => p.id === activaId) || lista[0];
  const entornoActual = huellaEntornoPantalla();
  const entornoCambio = Boolean(encontrada?.huella && encontrada.huella !== entornoActual);
  return {
    pantalla: encontrada,
    todas: lista,
    entornoCambio,
  };
};

export const seleccionarPantallaActiva = (id) => {
  const lista = leerPantallasCalibradas();
  const obj = lista.find((p) => p.id === id) || lista[0];
  try {
    localStorage.setItem(STORAGE_PANTALLA_ACTIVA_ID, obj.id);
    localStorage.setItem(STORAGE_CALIBRACION_PX_MM, String(obj.pxPorMm));
  } catch {
    /* silencioso */
  }
  return obj;
};

// Altura física exacta en mm para lectura cercana (1M = 1.454 mm) + ajuste fino tipográfico (%)
export const calcularFontSizeCercaPx = (
  m,
  pxPorMm = PX_POR_MM_CSS_DEFECTO,
  modoOptotipo = 'texto',
  ajusteFinoPorcentaje = 100
) => {
  const alturaFisicaMm = Number(m) * 1.454;
  const alturaPx = alturaFisicaMm * Math.max(1.5, Number(pxPorMm) || PX_POR_MM_CSS_DEFECTO);
  const factorTipografico = modoOptotipo === 'sloan' ? 0.72 : 0.448;
  const multiplicadorFino = Math.max(0.85, Math.min(1.2, (Number(ajusteFinoPorcentaje) || 100) / 100));
  return Math.max(4, Number(((alturaPx / factorTipografico) * multiplicadorFino).toFixed(2)));
};

// Altura física exacta en mm para optotipos de visión lejana (Snellen 20/denom a distanciaCm)
export const calcularAlturaOptotipoLejosMm = (denominadorSnellen, distanciaCm = 400) => {
  const distMetros = Number(distanciaCm) / 100;
  const denom = Number(denominadorSnellen);
  if (!distMetros || !denom) return 7.27;
  return Number(((distMetros * 1.454 * denom) / 20).toFixed(2));
};