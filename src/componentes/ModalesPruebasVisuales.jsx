import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { safeString } from '../utilidades.js';

const PruebaSensibilidadContrasteModal = lazy(() =>
  import('./PruebaSensibilidadContrasteModal.jsx')
);
const PruebaVisionColorModal = lazy(() => import('./PruebaVisionColorModal.jsx'));
const PruebaRejillaAmslerModal = lazy(() => import('./PruebaRejillaAmslerModal.jsx'));
const PruebaCampoVisualModal = lazy(() => import('./PruebaCampoVisualModal.jsx'));
const PruebaOjoSecoModal = lazy(() => import('./PruebaOjoSecoModal.jsx'));

const clasificarSensibilidadContraste = (logCs) => {
  const val = Number(logCs);
  if (Number.isNaN(val)) {
    return {
      estado: 'Sin dato',
      alterado: false,
      detalle: 'No evaluado',
    };
  }
  if (val >= 1.8) {
    return {
      estado: 'Normal',
      alterado: false,
      detalle: 'Sensibilidad al contraste conservada (≥ 1.80 log CS)',
    };
  }
  if (val >= 1.5) {
    return {
      estado: 'Reducción leve',
      alterado: true,
      detalle: 'Reducción leve (1.50–1.65 log CS) — vigilar opacidad de medios o película lagrimal',
    };
  }
  if (val >= 1.05) {
    return {
      estado: 'Reducción moderada',
      alterado: true,
      detalle: 'Reducción moderada (1.05–1.35 log CS) — impacto en visión nocturna y bajo contraste',
    };
  }
  return {
    estado: 'Reducción severa',
    alterado: true,
    detalle: 'Reducción severa (< 1.00 log CS) — deterioro visual funcional significativo',
  };
};

const PREGUNTAS_OSDI = [
  '1. Sensibilidad a la luz',
  '2. Sensación de arenilla en los ojos',
  '3. Dolor o ardor ocular',
  '4. Visión borrosa',
  '5. Mala visión',
  '6. Dificultad para leer',
  '7. Dificultad para conducir de noche',
  '8. Dificultad al usar computadora o cajero',
  '9. Dificultad para ver televisión',
  '10. Molestias con viento',
  '11. Molestias en lugares secos (baja humedad)',
  '12. Molestias con aire acondicionado',
];

const ESCALA_OSDI = [
  { val: 0, label: '0 · Nunca' },
  { val: 1, label: '1 · A veces' },
  { val: 2, label: '2 · La mitad' },
  { val: 3, label: '3 · Casi siempre' },
  { val: 4, label: '4 · Siempre' },
];

const OPCIONES_ISHIHARA = [
  { id: 'normal', label: 'Normal (≥ 8/10 láminas)', normal: true },
  { id: 'protan', label: 'Déficit rojo-verde (Protán)', normal: false },
  { id: 'deutan', label: 'Déficit rojo-verde (Deután)', normal: false },
  { id: 'severa', label: 'Discromatopsia severa / Acromatopsia', normal: false },
  { id: 'adquirida', label: 'Alteración asimétrica (sospecha adquirida)', normal: false },
];

const OPCIONES_AMSLER = [
  { id: 'normal', label: 'Normal (líneas rectas, punto visible)', normal: true },
  { id: 'metamorfopsia', label: 'Metamorfopsia (líneas onduladas/torcidas)', normal: false },
  { id: 'escotoma', label: 'Escotoma central o paracentral', normal: false },
  { id: 'micro_macro', label: 'Micropsia / Macropsia', normal: false },
];

const OPCIONES_CAMPO_VISUAL = [
  { id: 'normal', label: 'Normal (4 cuadrantes íntegros)', normal: true },
  { id: 'glaucoma', label: 'Escalón nasal / Escotoma arqueado', normal: false },
  { id: 'hemianopsia', label: 'Hemianopsia / Cuadrantanopsia', normal: false },
  { id: 'concentrica', label: 'Reducción concéntrica', normal: false },
];

const mapearDiagnosticoIshihara = (diagnosticoTexto = '') => {
  const limpio = safeString(diagnosticoTexto).toLowerCase();
  if (limpio.includes('protán') || limpio.includes('protan')) return 'protan';
  if (limpio.includes('deután') || limpio.includes('deutan')) return 'deutan';
  if (limpio.includes('severa') || limpio.includes('acromat')) return 'severa';
  if (limpio.includes('asim') || limpio.includes('adquirida')) return 'adquirida';
  if (limpio.includes('déficit') || limpio.includes('deficit')) return 'protan';
  return 'normal';
};

export default function ModalesPruebasVisuales({
  pacienteNombre = '',
  resultadosLectura = [],
  onAbrirCartillaLectura,
  onCambiarResumenPruebas,
  notasActuales = '',
  onAplicarNotasClinicas,
}) {
  // 'contraste' | 'color' | 'amsler' | 'campo' | 'ojo_seco' | null
  const [modalDigital, setModalDigital] = useState(null);
  // 'contraste_manual' | 'color' | 'amsler' | 'campo' | 'ojo_seco' | null
  const [modalManual, setModalManual] = useState(null);

  // 1. Sensibilidad al contraste
  const [contraste, setContraste] = useState({
    odLogCs: '',
    oiLogCs: '',
    aoLogCs: '',
    tocado: false,
  });

  // 2. Visión de color (Ishihara)
  const [colorTest, setColorTest] = useState({
    od: '',
    oi: '',
    laminasOd: '',
    laminasOi: '',
    asimetria: false,
    tocado: false,
  });

  // 3. Rejilla de Amsler
  const [amsler, setAmsler] = useState({
    od: '',
    oi: '',
    observacion: '',
    tocado: false,
  });

  // 4. Campo visual
  const [campoVisual, setCampoVisual] = useState({
    od: '',
    oi: '',
    puntosOd: '',
    puntosOi: '',
    observacion: '',
    tocado: false,
  });

  // 6. Ojo seco (Cuestionario 0-100 + TBUT + Schirmer I)
  const [ojoSeco, setOjoSeco] = useState({
    puntajeDigital: null,
    gradoDigital: '',
    alteradoDigital: false,
    respuestasOsdi: Array(12).fill(null),
    tbutOd: '',
    tbutOi: '',
    schirmerOd: '',
    schirmerOi: '',
    tocado: false,
  });

  // Bloque inferior: Pruebas adicionales
  const [pruebasAdicionales, setPruebasAdicionales] = useState('');

  useEffect(() => {
    if (!modalManual) return undefined;
    const manejarEsc = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setModalManual(null);
      }
    };
    window.addEventListener('keydown', manejarEsc);
    return () => window.removeEventListener('keydown', manejarEsc);
  }, [modalManual]);

  // Cálculo automático de puntaje OSDI / Ojo seco (0 - 100)
  const calculoOjoSeco = useMemo(() => {
    if (typeof ojoSeco.puntajeDigital === 'number') {
      return {
        puntaje: ojoSeco.puntajeDigital,
        grado: ojoSeco.gradoDigital || (ojoSeco.alteradoDigital ? 'Alterado' : 'Normal (0–12)'),
        alterado: Boolean(ojoSeco.alteradoDigital),
      };
    }
    const contestadas = ojoSeco.respuestasOsdi.filter((v) => typeof v === 'number');
    if (contestadas.length === 0) return null;
    const suma = contestadas.reduce((acc, v) => acc + v, 0);
    const puntaje = Math.round((suma * 25) / contestadas.length);
    if (puntaje <= 12) return { puntaje, grado: 'Normal (0–12)', alterado: false };
    if (puntaje <= 22) return { puntaje, grado: 'Ojo seco leve (13–22)', alterado: true };
    if (puntaje <= 32) return { puntaje, grado: 'Ojo seco moderado (23–32)', alterado: true };
    return { puntaje, grado: 'Ojo seco severo (33–100)', alterado: true };
  }, [ojoSeco.puntajeDigital, ojoSeco.gradoDigital, ojoSeco.alteradoDigital, ojoSeco.respuestasOsdi]);

  // Evaluación clínica de las 6 pruebas -> alertasRojas y hallazgosGenerales para Resumen en vivo
  const analisisPruebas = useMemo(() => {
    const alertasRojas = [];
    const hallazgosGenerales = [];

    // 1. Contraste
    const cOd = clasificarSensibilidadContraste(contraste.odLogCs);
    const cOi = clasificarSensibilidadContraste(contraste.oiLogCs);
    const cAo = clasificarSensibilidadContraste(contraste.aoLogCs);
    if (contraste.odLogCs && cOd.alterado) {
      alertasRojas.push(`Contraste OD alterado (${contraste.odLogCs} log CS · ${cOd.estado})`);
    }
    if (contraste.oiLogCs && cOi.alterado) {
      alertasRojas.push(`Contraste OI alterado (${contraste.oiLogCs} log CS · ${cOi.estado})`);
    }
    if (contraste.aoLogCs && cAo.alterado) {
      alertasRojas.push(`Contraste AO alterado (${contraste.aoLogCs} log CS · ${cAo.estado})`);
    }
    if (
      (contraste.odLogCs || contraste.oiLogCs || contraste.aoLogCs) &&
      !cOd.alterado &&
      !cOi.alterado &&
      !cAo.alterado
    ) {
      hallazgosGenerales.push(
        `Contraste normal (OD ${contraste.odLogCs || '—'} / OI ${contraste.oiLogCs || '—'} log CS)`
      );
    }

    // 2. Visión de color
    const colOdObj = OPCIONES_ISHIHARA.find((o) => o.id === colorTest.od);
    const colOiObj = OPCIONES_ISHIHARA.find((o) => o.id === colorTest.oi);
    if (colOdObj && !colOdObj.normal) {
      alertasRojas.push(
        `Ishihara OD${colorTest.laminasOd ? ` (${colorTest.laminasOd})` : ''}: ${colOdObj.label}`
      );
    }
    if (colOiObj && !colOiObj.normal) {
      alertasRojas.push(
        `Ishihara OI${colorTest.laminasOi ? ` (${colorTest.laminasOi})` : ''}: ${colOiObj.label}`
      );
    }
    if (colorTest.asimetria) {
      alertasRojas.push('Ishihara: asimetría interocular (descartar discromatopsia adquirida)');
    }
    if (colOdObj?.normal && colOiObj?.normal && !colorTest.asimetria) {
      hallazgosGenerales.push(
        `Visión de color normal (${colorTest.laminasOd || 'OD'} / ${colorTest.laminasOi || 'OI'})`
      );
    }

    // 3. Rejilla de Amsler
    const amsOdObj = OPCIONES_AMSLER.find((o) => o.id === amsler.od);
    const amsOiObj = OPCIONES_AMSLER.find((o) => o.id === amsler.oi);
    if (amsOdObj && !amsOdObj.normal) {
      alertasRojas.push(`Amsler OD alterado: ${amsOdObj.label}`);
    }
    if (amsOiObj && !amsOiObj.normal) {
      alertasRojas.push(`Amsler OI alterado: ${amsOiObj.label}`);
    }
    if (amsOdObj?.normal && amsOiObj?.normal) {
      hallazgosGenerales.push('Rejilla de Amsler normal AO');
    }

    // 4. Campo visual
    const cvOdObj = OPCIONES_CAMPO_VISUAL.find((o) => o.id === campoVisual.od);
    const cvOiObj = OPCIONES_CAMPO_VISUAL.find((o) => o.id === campoVisual.oi);
    if (cvOdObj && !cvOdObj.normal) {
      alertasRojas.push(
        `Campo visual OD alterado${campoVisual.puntosOd ? ` (${campoVisual.puntosOd})` : ''}: ${cvOdObj.label}`
      );
    }
    if (cvOiObj && !cvOiObj.normal) {
      alertasRojas.push(
        `Campo visual OI alterado${campoVisual.puntosOi ? ` (${campoVisual.puntosOi})` : ''}: ${cvOiObj.label}`
      );
    }
    if (cvOdObj?.normal && cvOiObj?.normal) {
      hallazgosGenerales.push('Campo visual normal AO');
    }

    // 5. Cartilla de lectura
    if (Array.isArray(resultadosLectura) && resultadosLectura.length > 0) {
      const noLeyo = resultadosLectura.some((r) => r.noLeyo);
      if (noLeyo) {
        alertasRojas.push('Cartilla de lectura: paciente no logró leer');
      } else {
        const ultimo = resultadosLectura[0];
        hallazgosGenerales.push(`Lectura ${ultimo.ojo}: ${ultimo.avJaeger} (${ultimo.velocidadMax} ppm)`);
      }
    }

    // 6. Ojo seco
    if (calculoOjoSeco) {
      if (calculoOjoSeco.alterado) {
        alertasRojas.push(`Ojo seco ${calculoOjoSeco.puntaje}/100 · ${calculoOjoSeco.grado}`);
      } else {
        hallazgosGenerales.push(`Ojo seco ${calculoOjoSeco.puntaje}/100 (Normal)`);
      }
    }
    const tbutOdNum = parseFloat(ojoSeco.tbutOd);
    const tbutOiNum = parseFloat(ojoSeco.tbutOi);
    if (!Number.isNaN(tbutOdNum) && tbutOdNum < 10) {
      alertasRojas.push(`TBUT OD reducido (${tbutOdNum} s · normal ≥ 10 s)`);
    }
    if (!Number.isNaN(tbutOiNum) && tbutOiNum < 10) {
      alertasRojas.push(`TBUT OI reducido (${tbutOiNum} s · normal ≥ 10 s)`);
    }

    const schOdNum = parseFloat(ojoSeco.schirmerOd);
    const schOiNum = parseFloat(ojoSeco.schirmerOi);
    if (!Number.isNaN(schOdNum) && schOdNum < 10) {
      alertasRojas.push(`Schirmer I OD bajo (${schOdNum} mm · normal ≥ 10 mm)`);
    }
    if (!Number.isNaN(schOiNum) && schOiNum < 10) {
      alertasRojas.push(`Schirmer I OI bajo (${schOiNum} mm · normal ≥ 10 mm)`);
    }

    return {
      alertasRojas,
      hallazgosGenerales,
    };
  }, [contraste, colorTest, amsler, campoVisual, resultadosLectura, calculoOjoSeco, ojoSeco]);

  useEffect(() => {
    if (typeof onCambiarResumenPruebas === 'function') {
      onCambiarResumenPruebas(analisisPruebas);
    }
  }, [analisisPruebas, onCambiarResumenPruebas]);

  const manejarResultadoContrasteDigital = (res) => {
    setContraste({
      odLogCs: res?.od?.logCs || '',
      oiLogCs: res?.oi?.logCs || '',
      aoLogCs: res?.ao?.logCs || '',
      tocado: true,
    });
  };

  const manejarResultadoColorDigital = (res) => {
    setColorTest({
      od: mapearDiagnosticoIshihara(res?.odDiagnostico),
      oi: mapearDiagnosticoIshihara(res?.oiDiagnostico),
      laminasOd: typeof res?.odAciertos === 'number' ? `${res.odAciertos}/10` : '',
      laminasOi: typeof res?.oiAciertos === 'number' ? `${res.oiAciertos}/10` : '',
      asimetria: Boolean(res?.asimetriaAdquirida),
      tocado: true,
    });
  };

  const manejarResultadoAmslerDigital = (res) => {
    setAmsler({
      od: res?.od?.alterado ? res.od.tipo || 'metamorfopsia' : 'normal',
      oi: res?.oi?.alterado ? res.oi.tipo || 'metamorfopsia' : 'normal',
      observacion: [
        res?.od?.alterado ? `OD: ${res.od.detalle}` : '',
        res?.oi?.alterado ? `OI: ${res.oi.detalle}` : '',
      ]
        .filter(Boolean)
        .join(' · '),
      tocado: true,
    });
  };

  const manejarResultadoCampoDigital = (res) => {
    setCampoVisual({
      od: res?.od?.alterado ? 'glaucoma' : 'normal',
      oi: res?.oi?.alterado ? 'glaucoma' : 'normal',
      puntosOd: typeof res?.od?.vistos === 'number' ? `${res.od.vistos}/16` : '',
      puntosOi: typeof res?.oi?.vistos === 'number' ? `${res.oi.vistos}/16` : '',
      observacion: [
        res?.od?.alterado ? `OD: ${res.od.detalle}` : '',
        res?.oi?.alterado ? `OI: ${res.oi.detalle}` : '',
      ]
        .filter(Boolean)
        .join(' · '),
      tocado: true,
    });
  };

  const manejarResultadoOjoSecoDigital = (res) => {
    setOjoSeco((prev) => ({
      ...prev,
      puntajeDigital: typeof res?.puntaje === 'number' ? res.puntaje : null,
      gradoDigital: res?.grado || '',
      alteradoDigital: Boolean(res?.alterado),
      tocado: true,
    }));
  };

  const integrarPruebasEnNotas = () => {
    const partes = [
      ...analisisPruebas.alertasRojas,
      ...analisisPruebas.hallazgosGenerales,
      safeString(pruebasAdicionales).trim()
        ? `Adicionales: ${safeString(pruebasAdicionales).trim()}`
        : '',
    ].filter(Boolean);

    if (partes.length === 0) return;
    const linea = `Pruebas visuales: ${partes.join(' · ')}`;
    const limpio = safeString(notasActuales).trim();
    if (!limpio.includes(linea) && typeof onAplicarNotasClinicas === 'function') {
      onAplicarNotasClinicas(limpio ? `${limpio} • ${linea}` : linea);
    }
  };

  const tarjetas = [
    {
      id: 'contraste',
      titulo: 'Sensibilidad al contraste',
      subtitulo: 'Pelli-Robson · letras que se van aclarando (normal ≥ 1.80 log CS)',
      completa: Boolean(contraste.odLogCs || contraste.oiLogCs || contraste.aoLogCs || contraste.tocado),
      resumen:
        contraste.odLogCs || contraste.oiLogCs
          ? `OD ${contraste.odLogCs || '—'} · OI ${contraste.oiLogCs || '—'} · AO ${contraste.aoLogCs || '—'} log CS`
          : 'Sin resultado todavía',
      onDigital: () => setModalDigital('contraste'),
      onManual: () => setModalManual('contraste_manual'),
    },
    {
      id: 'color',
      titulo: 'Visión de color',
      subtitulo: 'Ishihara (daltónico) · 10 láminas por ojo (normal ≥ 8/10)',
      completa: Boolean(colorTest.od || colorTest.oi || colorTest.tocado),
      resumen:
        colorTest.od || colorTest.oi
          ? `OD: ${colorTest.laminasOd || OPCIONES_ISHIHARA.find((o) => o.id === colorTest.od)?.label || '—'} · OI: ${colorTest.laminasOi || OPCIONES_ISHIHARA.find((o) => o.id === colorTest.oi)?.label || '—'}`
          : 'Sin resultado todavía',
      onDigital: () => setModalDigital('color'),
      onManual: () => setModalManual('color'),
    },
    {
      id: 'amsler',
      titulo: 'Rejilla de Amsler',
      subtitulo: 'Mácula · 20 × 20 cuadros a 40 cm (cada ojo por separado)',
      completa: Boolean(amsler.od || amsler.oi || amsler.tocado),
      resumen:
        amsler.od || amsler.oi
          ? `OD: ${OPCIONES_AMSLER.find((o) => o.id === amsler.od)?.label || '—'} · OI: ${OPCIONES_AMSLER.find((o) => o.id === amsler.oi)?.label || '—'}`
          : 'Sin resultado todavía',
      onDigital: () => setModalDigital('amsler'),
      onManual: () => setModalManual('amsler'),
    },
    {
      id: 'campo',
      titulo: 'Campo visual',
      subtitulo: 'Campímetro supraumbral · 4 cuadrantes hasta 30° de fijación',
      completa: Boolean(campoVisual.od || campoVisual.oi || campoVisual.tocado),
      resumen:
        campoVisual.od || campoVisual.oi
          ? `OD: ${campoVisual.puntosOd || OPCIONES_CAMPO_VISUAL.find((o) => o.id === campoVisual.od)?.label || '—'} · OI: ${campoVisual.puntosOi || OPCIONES_CAMPO_VISUAL.find((o) => o.id === campoVisual.oi)?.label || '—'}`
          : 'Sin resultado todavía',
      onDigital: () => setModalDigital('campo'),
      onManual: () => setModalManual('campo'),
    },
    {
      id: 'lectura',
      titulo: 'Cartilla de lectura',
      subtitulo: 'Velocidad de lectura y letra crítica de cerca calibrada',
      completa: Array.isArray(resultadosLectura) && resultadosLectura.length > 0,
      resumen:
        Array.isArray(resultadosLectura) && resultadosLectura.length > 0
          ? `${resultadosLectura.length} medición(es) registrada(s)`
          : 'Abrir cartilla calibrada',
      onDigital: () => onAbrirCartillaLectura?.(),
    },
    {
      id: 'ojo_seco',
      titulo: 'Ojo seco',
      subtitulo: 'Cuestionario digital (0–100) + BUT (≥ 10 s) y Schirmer I (≥ 15 mm)',
      completa: Boolean(
        calculoOjoSeco ||
          ojoSeco.tbutOd ||
          ojoSeco.tbutOi ||
          ojoSeco.schirmerOd ||
          ojoSeco.schirmerOi ||
          ojoSeco.tocado
      ),
      resumen:
        calculoOjoSeco || ojoSeco.tbutOd || ojoSeco.schirmerOd
          ? `${calculoOjoSeco ? `${calculoOjoSeco.puntaje}/100 (${calculoOjoSeco.grado})` : ''}${ojoSeco.tbutOd ? ` · TBUT OD ${ojoSeco.tbutOd}s` : ''}${ojoSeco.schirmerOd ? ` · Schirmer OD ${ojoSeco.schirmerOd}mm` : ''}`.replace(/^\s*·\s*/, '')
          : 'Sin resultado todavía',
      onDigital: () => setModalDigital('ojo_seco'),
      onManual: () => setModalManual('ojo_seco'),
    },
  ];

  const totalCompletadas = tarjetas.filter((t) => t.completa).length;

  return (
    <div className="space-y-5">
      {/* Cabecera */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2">
        <div>
          <h3 className="text-base font-black text-slate-900">
            Pruebas visuales <span className="text-xs font-normal text-slate-500">(Opcional)</span>
          </h3>
          <p className="text-xs text-slate-500">
            Aplica pruebas digitales en pantalla o anota hallazgos manuales. Todo valor fuera de rango aparece en rojo en el Resumen en vivo.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-slate-500">
            {totalCompletadas} de 6 pruebas con resultado
          </span>
          {(analisisPruebas.alertasRojas.length > 0 ||
            analisisPruebas.hallazgosGenerales.length > 0 ||
            safeString(pruebasAdicionales).trim()) && (
            <button
              type="button"
              onClick={integrarPruebasEnNotas}
              className="px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold"
            >
              Pasar hallazgos a notas
            </button>
          )}
        </div>
      </div>

      {/* Cuadrícula de 6 pruebas */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {tarjetas.map((card) => (
          <div
            key={card.id}
            className={`p-4 rounded-2xl border flex flex-col justify-between gap-3 transition ${
              card.completa
                ? 'bg-teal-50/40 border-teal-300'
                : 'bg-white border-slate-200'
            }`}
          >
            <div className="space-y-1">
              <div className="flex items-start justify-between gap-2">
                <span className="font-black text-sm text-slate-900">{card.titulo}</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-black shrink-0 ${
                    card.completa
                      ? 'bg-emerald-100 text-emerald-900'
                      : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {card.completa ? 'Completa' : 'Opcional'}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 leading-snug">{card.subtitulo}</p>
              <p className="text-xs font-semibold text-slate-800 pt-1">{card.resumen}</p>
            </div>

            <div className="flex flex-wrap gap-1.5 pt-1 border-t border-slate-100">
              {typeof card.onDigital === 'function' && (
                <button
                  type="button"
                  onClick={card.onDigital}
                  className="flex-1 px-2.5 py-1.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-[11px] text-center"
                >
                  Aplicar prueba digital
                </button>
              )}
              {typeof card.onManual === 'function' && (
                <button
                  type="button"
                  onClick={card.onManual}
                  className="flex-1 px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-bold text-[11px] text-center"
                >
                  Anotar a mano
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Bloque inferior: Pruebas adicionales */}
      <div className="bg-slate-50/80 border border-slate-200 rounded-2xl p-4 space-y-2 text-xs">
        <div className="flex items-center justify-between">
          <h4 className="font-black text-slate-900">Pruebas adicionales</h4>
          <span className="text-[11px] text-slate-500">
            Exoftalmometría, biometría, topografía corneal, OCT y más
          </span>
        </div>
        <textarea
          value={pruebasAdicionales}
          onChange={(e) => setPruebasAdicionales(e.target.value)}
          rows={2}
          placeholder="Escribe aquí hallazgos de paquimetría, topografía, biometría, OCT o exoftalmometría..."
          className="w-full p-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 outline-none focus:ring-2 focus:ring-teal-500 resize-none"
        />
      </div>

      {/* MODALES DIGITALES BAJO DEMANDA (LAZY) */}
      <Suspense fallback={null}>
        {modalDigital === 'contraste' && (
          <PruebaSensibilidadContrasteModal
            abierto
            onCerrar={() => setModalDigital(null)}
            onGuardarResultado={manejarResultadoContrasteDigital}
            pacienteNombre={pacienteNombre}
          />
        )}
        {modalDigital === 'color' && (
          <PruebaVisionColorModal
            abierto
            onCerrar={() => setModalDigital(null)}
            onGuardarResultado={manejarResultadoColorDigital}
            pacienteNombre={pacienteNombre}
          />
        )}
        {modalDigital === 'amsler' && (
          <PruebaRejillaAmslerModal
            abierto
            onCerrar={() => setModalDigital(null)}
            onGuardarResultado={manejarResultadoAmslerDigital}
            pacienteNombre={pacienteNombre}
          />
        )}
        {modalDigital === 'campo' && (
          <PruebaCampoVisualModal
            abierto
            onCerrar={() => setModalDigital(null)}
            onGuardarResultado={manejarResultadoCampoDigital}
            pacienteNombre={pacienteNombre}
          />
        )}
        {modalDigital === 'ojo_seco' && (
          <PruebaOjoSecoModal
            abierto
            onCerrar={() => setModalDigital(null)}
            onGuardarResultado={manejarResultadoOjoSecoDigital}
            pacienteNombre={pacienteNombre}
          />
        )}
      </Suspense>

      {/* MODAL MANUAL: SENSIBILIDAD AL CONTRASTE */}
      {modalManual === 'contraste_manual' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Anotar sensibilidad al contraste"
          onClick={() => setModalManual(null)}
          className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden text-xs"
          >
            <div className="px-5 py-3.5 bg-slate-50 border-b flex justify-between items-center">
              <div>
                <h4 className="text-base font-black text-slate-900">Sensibilidad al contraste (manual)</h4>
                <p className="text-slate-500">Normal ≥ 1.80 log CS · Reducción leve 1.50–1.65 · Moderada 1.05–1.35</p>
              </div>
              <button
                type="button"
                onClick={() => setModalManual(null)}
                className="px-3.5 py-1.5 rounded-lg bg-slate-900 text-white font-bold"
              >
                Listo
              </button>
            </div>
            <div className="p-5 grid grid-cols-3 gap-3">
              {[
                { key: 'odLogCs', label: 'OD (log CS)' },
                { key: 'oiLogCs', label: 'OI (log CS)' },
                { key: 'aoLogCs', label: 'AO (log CS)' },
              ].map((item) => (
                <div key={item.key}>
                  <label className="block font-bold text-slate-700 mb-1">{item.label}</label>
                  <input
                    type="number"
                    step="0.15"
                    min="0"
                    max="2.25"
                    placeholder="1.80"
                    value={contraste[item.key]}
                    onChange={(e) =>
                      setContraste((p) => ({ ...p, [item.key]: e.target.value, tocado: true }))
                    }
                    className="w-full p-2.5 rounded-xl border border-slate-300 text-center font-mono font-bold text-slate-900"
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* MODAL MANUAL: VISIÓN DE COLOR (ISHIHARA) */}
      {modalManual === 'color' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Visión de color (Ishihara)"
          onClick={() => setModalManual(null)}
          className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl overflow-hidden text-xs"
          >
            <div className="px-5 py-3.5 bg-slate-50 border-b flex justify-between items-center gap-2">
              <div>
                <h4 className="text-base font-black text-slate-900">Visión de color (Test de Ishihara)</h4>
                <p className="text-slate-500">Normal: ≥ 8/10 láminas correctas en cada ojo por separado.</p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setColorTest({
                      od: 'normal',
                      oi: 'normal',
                      laminasOd: '10/10',
                      laminasOi: '10/10',
                      asimetria: false,
                      tocado: true,
                    })
                  }
                  className="px-3 py-1.5 rounded-lg border border-teal-300 bg-teal-50 text-teal-900 font-bold"
                >
                  Todo normal
                </button>
                <button
                  type="button"
                  onClick={() => setModalManual(null)}
                  className="px-3.5 py-1.5 rounded-lg bg-slate-900 text-white font-bold"
                >
                  Listo
                </button>
              </div>
            </div>
            <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
              {['od', 'oi'].map((ojo) => (
                <div key={ojo} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2.5">
                  <p className="font-black text-slate-900 uppercase">
                    {ojo === 'od' ? 'Ojo Derecho (OD)' : 'Ojo Izquierdo (OI)'}
                  </p>
                  <select
                    value={colorTest[ojo]}
                    onChange={(e) => setColorTest((p) => ({ ...p, [ojo]: e.target.value, tocado: true }))}
                    className="w-full p-2 rounded-xl border border-slate-300 bg-white font-bold"
                  >
                    <option value="">— Seleccionar —</option>
                    {OPCIONES_ISHIHARA.map((op) => (
                      <option key={op.id} value={op.id}>{op.label}</option>
                    ))}
                  </select>
                  <input
                    type="text"
                    placeholder="Láminas leídas (ej: 10/10)"
                    value={colorTest[ojo === 'od' ? 'laminasOd' : 'laminasOi']}
                    onChange={(e) =>
                      setColorTest((p) => ({
                        ...p,
                        [ojo === 'od' ? 'laminasOd' : 'laminasOi']: e.target.value,
                        tocado: true,
                      }))
                    }
                    className="w-full p-2 rounded-xl border border-slate-300 bg-white font-semibold"
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* MODAL MANUAL: REJILLA DE AMSLER */}
      {modalManual === 'amsler' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Rejilla de Amsler"
          onClick={() => setModalManual(null)}
          className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl overflow-hidden text-xs"
          >
            <div className="px-5 py-3.5 bg-slate-50 border-b flex justify-between items-center gap-2">
              <div>
                <h4 className="text-base font-black text-slate-900">Rejilla de Amsler (Mácula 10°–20°)</h4>
                <p className="text-slate-500">Evaluar a 33–40 cm con corrección de cerca fijando el punto central.</p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setAmsler({ od: 'normal', oi: 'normal', observacion: '', tocado: true })}
                  className="px-3 py-1.5 rounded-lg border border-teal-300 bg-teal-50 text-teal-900 font-bold"
                >
                  Todo normal
                </button>
                <button
                  type="button"
                  onClick={() => setModalManual(null)}
                  className="px-3.5 py-1.5 rounded-lg bg-slate-900 text-white font-bold"
                >
                  Listo
                </button>
              </div>
            </div>
            <div className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {['od', 'oi'].map((ojo) => (
                  <div key={ojo} className="space-y-1.5">
                    <label className="block font-black text-slate-800">
                      {ojo === 'od' ? 'Ojo Derecho (OD)' : 'Ojo Izquierdo (OI)'}
                    </label>
                    <select
                      value={amsler[ojo]}
                      onChange={(e) => setAmsler((p) => ({ ...p, [ojo]: e.target.value, tocado: true }))}
                      className="w-full p-2.5 rounded-xl border border-slate-300 bg-slate-50 font-bold"
                    >
                      <option value="">— Seleccionar —</option>
                      {OPCIONES_AMSLER.map((op) => (
                        <option key={op.id} value={op.id}>{op.label}</option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Ubicación / cuadrante afectado (si aplica)</label>
                <input
                  type="text"
                  placeholder="Ej: Ondulación paracentral nasal superior en OD..."
                  value={amsler.observacion}
                  onChange={(e) => setAmsler((p) => ({ ...p, observacion: e.target.value, tocado: true }))}
                  className="w-full p-2.5 rounded-xl border border-slate-300 bg-slate-50 font-semibold"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL MANUAL: CAMPO VISUAL */}
      {modalManual === 'campo' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Campo visual"
          onClick={() => setModalManual(null)}
          className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl overflow-hidden text-xs"
          >
            <div className="px-5 py-3.5 bg-slate-50 border-b flex justify-between items-center gap-2">
              <div>
                <h4 className="text-base font-black text-slate-900">Campo visual (manual)</h4>
                <p className="text-slate-500">Tamizaje de los 4 cuadrantes hasta 30° de fijación.</p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setCampoVisual((p) => ({ ...p, od: 'normal', oi: 'normal', tocado: true }))
                  }
                  className="px-3 py-1.5 rounded-lg border border-teal-300 bg-teal-50 text-teal-900 font-bold"
                >
                  Todo normal
                </button>
                <button
                  type="button"
                  onClick={() => setModalManual(null)}
                  className="px-3.5 py-1.5 rounded-lg bg-slate-900 text-white font-bold"
                >
                  Listo
                </button>
              </div>
            </div>
            <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
              {['od', 'oi'].map((ojo) => (
                <div key={ojo} className="space-y-1.5">
                  <label className="block font-black text-slate-800">
                    {ojo === 'od' ? 'Ojo Derecho (OD)' : 'Ojo Izquierdo (OI)'}
                  </label>
                  <select
                    value={campoVisual[ojo]}
                    onChange={(e) =>
                      setCampoVisual((p) => ({ ...p, [ojo]: e.target.value, tocado: true }))
                    }
                    className="w-full p-2.5 rounded-xl border border-slate-300 bg-slate-50 font-bold"
                  >
                    <option value="">— Seleccionar —</option>
                    {OPCIONES_CAMPO_VISUAL.map((op) => (
                      <option key={op.id} value={op.id}>{op.label}</option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* MODAL MANUAL: OJO SECO (OSDI 12 PREGUNTAS + TBUT + SCHIRMER I) */}
      {modalManual === 'ojo_seco' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Evaluación de ojo seco"
          onClick={() => setModalManual(null)}
          className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl overflow-hidden my-auto text-xs max-h-[90vh] flex flex-col"
          >
            <div className="px-5 py-3.5 bg-slate-50 border-b flex justify-between items-center gap-2 shrink-0">
              <div>
                <h4 className="text-base font-black text-slate-900">Evaluación de Ojo Seco (OSDI + TBUT + Schirmer)</h4>
                <p className="text-slate-500">
                  OSDI normal: 0–12 · TBUT normal: ≥ 10 s · Schirmer I normal: ≥ 15 mm (alterado &lt; 10 mm).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalManual(null)}
                className="px-4 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white font-bold"
              >
                Guardar y cerrar
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-5">
              {/* Pruebas objetivas: TBUT y Schirmer */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { key: 'tbutOd', label: 'TBUT OD (seg)', placeholder: '12' },
                  { key: 'tbutOi', label: 'TBUT OI (seg)', placeholder: '12' },
                  { key: 'schirmerOd', label: 'Schirmer OD (mm)', placeholder: '15' },
                  { key: 'schirmerOi', label: 'Schirmer OI (mm)', placeholder: '15' },
                ].map((f) => (
                  <div key={f.key} className="p-2.5 rounded-xl border border-slate-200 bg-slate-50/70">
                    <label className="block font-bold text-slate-700 mb-1">{f.label}</label>
                    <input
                      type="number"
                      step="1"
                      min="0"
                      placeholder={f.placeholder}
                      value={ojoSeco[f.key]}
                      onChange={(e) =>
                        setOjoSeco((p) => ({
                          ...p,
                          [f.key]: e.target.value,
                          tocado: true,
                        }))
                      }
                      className="w-full p-2 rounded-lg border border-slate-300 bg-white text-center font-mono font-bold text-slate-900"
                    />
                  </div>
                ))}
              </div>

              {/* Cuestionario OSDI 12 preguntas */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-black text-slate-900">Cuestionario OSDI (última semana)</span>
                  {calculoOjoSeco && (
                    <span
                      className={`px-3 py-1 rounded-full font-black ${
                        calculoOjoSeco.alterado
                          ? 'bg-rose-100 text-rose-800 border border-rose-200'
                          : 'bg-emerald-100 text-emerald-900 border border-emerald-200'
                      }`}
                    >
                      Puntaje: {calculoOjoSeco.puntaje}/100 · {calculoOjoSeco.grado}
                    </span>
                  )}
                </div>

                <div className="space-y-2">
                  {PREGUNTAS_OSDI.map((preg, idx) => (
                    <div
                      key={preg}
                      className="p-2.5 rounded-xl border border-slate-200 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <span className="font-semibold text-slate-800">{preg}</span>
                      <div className="flex flex-wrap gap-1">
                        {ESCALA_OSDI.map((op) => {
                          const activo = ojoSeco.respuestasOsdi[idx] === op.val;
                          return (
                            <button
                              key={op.val}
                              type="button"
                              onClick={() =>
                                setOjoSeco((prev) => {
                                  const copia = [...prev.respuestasOsdi];
                                  copia[idx] = activo ? null : op.val;
                                  return {
                                    ...prev,
                                    puntajeDigital: null,
                                    respuestasOsdi: copia,
                                    tocado: true,
                                  };
                                })
                              }
                              className={`px-2 py-1 rounded-lg font-bold border text-[11px] ${
                                activo
                                  ? 'bg-teal-700 text-white border-teal-700'
                                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                              }`}
                            >
                              {op.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}