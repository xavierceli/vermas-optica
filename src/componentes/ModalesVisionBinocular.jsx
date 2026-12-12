import { useEffect, useMemo, useState } from 'react';
import { safeString } from '../utilidades.js';

const OPCIONES_FORIA_H = [
  'Orto',
  '2 XP', '4 XP', '6 XP', '8 XP', '10 XP',
  '2 EP', '4 EP', '6 EP', '8 EP',
];

const OPCIONES_FORIA_V = [
  'Orto',
  '1 HD', '2 HD', '3 HD',
  '1 HI', '2 HI', '3 HI',
];

const TECNICAS_FORIA = [
  'Cover Test Alterno',
  'Cover Test Unilateral',
  'Von Graefe',
  'Maddox',
];

const OPCIONES_PPC = [
  '5 cm',
  '6 cm',
  '8 cm',
  '10 cm',
  '> 10 cm (alejado)',
  'No valorable',
];

const OPCIONES_RFP = [
  '20 / 18 / 15',
  '16 / 14 / 12',
  '14 / 12 / 10',
  '10 / 8 / 6 (baja)',
  'No valorable',
];

const OPCIONES_RFN = [
  '12 / 10 / 8',
  '10 / 8 / 6',
  '8 / 6 / 4 (baja)',
  'No valorable',
];

const OPCIONES_RFV = [
  '4 / 2',
  '6 / 4',
  '8 / 6',
  '2 / 1 (baja)',
];

const OPCIONES_ESTEREOPSIS_CONV = [
  '40 seg.',
  '60 seg.',
  '100 seg.',
  '200 seg.',
  '400 seg.',
  'No valorable',
];

const MUSCULOS_OD = ['RS', 'OI', 'RL', 'RM', 'RI', 'OS'];
const MUSCULOS_OI = ['OI', 'RS', 'RM', 'RL', 'OS', 'RI'];
const ESCALA_MOTILIDAD = ['-4', '-3', '-2', '-1', '0', '+1', '+2', '+3', '+4'];

const OPCIONES_HIRSCHBERG = ['Centrado', 'Nasal', 'Temporal', 'Superior', 'Inferior'];
const OPCIONES_KAPPA = ['Cero', 'Positivo', 'Negativo'];

const OPCIONES_WORTH = [
  { id: '4_luces', label: '4 luces', interpretacion: 'Fusión', normal: true },
  { id: '2_rojas', label: '2 rojas', interpretacion: 'Supresión de OI', normal: false },
  { id: '3_verdes', label: '3 verdes', interpretacion: 'Supresión de OD', normal: false },
  { id: 'alterna', label: 'Alterna 2 y 3', interpretacion: 'Supresión alternante', normal: false },
  { id: '5_der', label: '5: rojas a la derecha', interpretacion: 'Diplopía homónima (endodesviación)', normal: false },
  { id: '5_izq', label: '5: rojas a la izquierda', interpretacion: 'Diplopía cruzada (exodesviación)', normal: false },
];

const OPCIONES_MADDOX_H = ['Orto', '2 Δ exo', '4 Δ exo', '6 Δ exo', '2 Δ endo', '4 Δ endo'];
const OPCIONES_MADDOX_V = ['Orto', '1 Δ HD', '2 Δ HD', '1 Δ HI', '2 Δ HI'];
const OPCIONES_THORINGTON = ['Orto', '2 Δ exo', '4 Δ exo', '6 Δ exo', '2 Δ endo', '4 Δ endo'];

const TESTS_ESTEREOPSIS = [
  { id: 'Titmus (Mosca)', valores: ['40"', '50"', '60"', '80"', '100"', '140"', '200"', '400"', '3000" (Mosca)', 'Negativo'] },
  { id: 'Randot', valores: ['20"', '25"', '30"', '40"', '50"', '70"', '100"', '140"', '200"', '400"', 'Negativo'] },
  { id: 'TNO', valores: ['15"', '30"', '60"', '120"', '240"', '480"', 'Negativo'] },
  { id: 'Lang', valores: ['200" (Lang II)', '550" (Lang I)', 'Parcial', 'Negativo'] },
];

const METODOS_AA = ['Donders (acercamiento)', 'Sheard (lentes negativos)', 'Alejamiento'];
const OPCIONES_ARP = ['-0.75', '-1.00', '-1.25', '-1.50', '-1.75', '-2.00', '-2.25', '-2.50', '-2.75', '-3.00'];
const OPCIONES_ARN = ['+1.00', '+1.25', '+1.50', '+1.75', '+2.00', '+2.25', '+2.50', '+2.75', '+3.00'];

export default function ModalesVisionBinocular({
  edadActual = '',
  onCambiarResumenBinocular,
  onAplicarNotasClinicas,
  notasActuales = '',
}) {
  const [modalActivo, setModalActivo] = useState(null); // 'forias' | 'convergencias' | 'motilidad' | 'binocular' | 'acomodacion' | null

  // 1. Forias (Cover Test)
  const [forias, setForias] = useState({
    lejosH: '',
    lejosV: '',
    cercaH: '',
    cercaV: '',
    tecnica: 'Cover Test Alterno',
    correccionColocada: true,
    tocado: false,
  });

  // 2. Convergencias
  const [convergencias, setConvergencias] = useState({
    ppc: '',
    rfp: '',
    rfn: '',
    rfvBu: '',
    rfvBd: '',
    estereopsis: '',
    tocado: false,
  });

  // 3. Motilidad y alineación
  const [motilidad, setMotilidad] = useState({
    od: { RS: '0', OI: '0', RL: '0', RM: '0', RI: '0', OS: '0' },
    oi: { OI: '0', RS: '0', RM: '0', RL: '0', OS: '0', RI: '0' },
    hirschberg: '',
    kappa: '',
    tocado: false,
  });

  // 4. Visión binocular (Worth, Maddox, Thorington, Estereopsis)
  const [binocular, setBinocular] = useState({
    worthLejos: '',
    worthCerca: '',
    maddoxH: '',
    maddoxV: '',
    thorington: '',
    testEstereo: 'Titmus (Mosca)',
    valorEstereo: '',
    tocado: false,
  });

  // 5. Acomodación
  const [acomodacion, setAcomodacion] = useState({
    metodoAA: 'Donders (acercamiento)',
    aaOd: '',
    aaOi: '',
    flexOd: '',
    flexOi: '',
    flexAo: '',
    arp: '',
    arn: '',
    tocado: false,
  });

  useEffect(() => {
    if (!modalActivo) return undefined;
    const manejarEsc = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setModalActivo(null);
      }
    };
    window.addEventListener('keydown', manejarEsc);
    return () => window.removeEventListener('keydown', manejarEsc);
  }, [modalActivo]);

  // Fórmula de Hofstetter para amplitud mínima esperada según edad
  const edadNum = parseFloat(edadActual);
  const aaEsperadaMin = useMemo(() => {
    if (Number.isNaN(edadNum) || edadNum <= 0) return 8.0;
    return Math.max(0.5, Number((15 - 0.25 * edadNum).toFixed(2)));
  }, [edadNum]);

  // Evaluación clínica de hallazgos anormales (para resaltado en rojo en el Resumen en vivo)
  const analisisClinico = useMemo(() => {
    const alertasRojas = [];
    const hallazgosGenerales = [];

    // 1. Forias
    if (forias.lejosH && forias.lejosH !== 'Orto' && forias.lejosH !== '2 XP') {
      alertasRojas.push(`Foria lejos: ${forias.lejosH}`);
    } else if (forias.lejosH) {
      hallazgosGenerales.push(`Lejos ${forias.lejosH}`);
    }
    if (forias.lejosV && forias.lejosV !== 'Orto') {
      alertasRojas.push(`Desviación vertical lejos: ${forias.lejosV}`);
    }
    if (forias.cercaH && !['Orto', '2 XP', '4 XP', '6 XP'].includes(forias.cercaH)) {
      alertasRojas.push(`Foria cerca descompensada: ${forias.cercaH}`);
    } else if (forias.cercaH) {
      hallazgosGenerales.push(`Cerca ${forias.cercaH}`);
    }
    if (forias.cercaV && forias.cercaV !== 'Orto') {
      alertasRojas.push(`Desviación vertical cerca: ${forias.cercaV}`);
    }

    // 2. Convergencias
    if (convergencias.ppc && ['10 cm', '> 10 cm (alejado)', 'No valorable'].includes(convergencias.ppc)) {
      alertasRojas.push(`PPC alejado (${convergencias.ppc}; normal ≤ 8 cm)`);
    } else if (convergencias.ppc) {
      hallazgosGenerales.push(`PPC ${convergencias.ppc}`);
    }
    if (convergencias.rfp && convergencias.rfp.includes('baja')) {
      alertasRojas.push(`RFP reducida (${convergencias.rfp})`);
    }
    if (convergencias.rfn && convergencias.rfn.includes('baja')) {
      alertasRojas.push(`RFN reducida (${convergencias.rfn})`);
    }
    if (convergencias.rfvBu && convergencias.rfvBu.includes('baja')) {
      alertasRojas.push(`RFV Base Up reducida (${convergencias.rfvBu})`);
    }
    if (convergencias.rfvBd && convergencias.rfvBd.includes('baja')) {
      alertasRojas.push(`RFV Base Down reducida (${convergencias.rfvBd})`);
    }

    // 3. Motilidad y alineación
    const altOd = Object.entries(motilidad.od).filter(([, v]) => v !== '0');
    const altOi = Object.entries(motilidad.oi).filter(([, v]) => v !== '0');
    if (altOd.length > 0) {
      alertasRojas.push(`Motilidad OD: ${altOd.map(([m, v]) => `${m} (${v})`).join(', ')}`);
    }
    if (altOi.length > 0) {
      alertasRojas.push(`Motilidad OI: ${altOi.map(([m, v]) => `${m} (${v})`).join(', ')}`);
    }
    if (motilidad.hirschberg && motilidad.hirschberg !== 'Centrado') {
      alertasRojas.push(`Hirschberg descentrado (${motilidad.hirschberg})`);
    }
    if (motilidad.kappa && motilidad.kappa !== 'Cero') {
      hallazgosGenerales.push(`Ángulo Kappa ${motilidad.kappa.toLowerCase()}`);
    }

    // 4. Visión binocular
    const wLejosObj = OPCIONES_WORTH.find((w) => w.id === binocular.worthLejos);
    const wCercaObj = OPCIONES_WORTH.find((w) => w.id === binocular.worthCerca);
    if (wLejosObj && !wLejosObj.normal) {
      alertasRojas.push(`Worth lejos: ${wLejosObj.interpretacion}`);
    }
    if (wCercaObj && !wCercaObj.normal) {
      alertasRojas.push(`Worth cerca: ${wCercaObj.interpretacion}`);
    }
    if (binocular.maddoxH && binocular.maddoxH !== 'Orto') {
      if (['6 Δ exo', '2 Δ endo', '4 Δ endo'].includes(binocular.maddoxH)) {
        alertasRojas.push(`Maddox H: ${binocular.maddoxH}`);
      } else {
        hallazgosGenerales.push(`Maddox H ${binocular.maddoxH}`);
      }
    }
    if (binocular.maddoxV && binocular.maddoxV !== 'Orto') {
      alertasRojas.push(`Maddox V: ${binocular.maddoxV}`);
    }
    if (binocular.thorington && binocular.thorington !== 'Orto') {
      if (['6 Δ exo', '2 Δ endo', '4 Δ endo'].includes(binocular.thorington)) {
        alertasRojas.push(`Thorington: ${binocular.thorington}`);
      } else {
        hallazgosGenerales.push(`Thorington ${binocular.thorington}`);
      }
    }
    if (binocular.valorEstereo && ['100"', '140"', '200"', '240"', '400"', '480"', '3000" (Mosca)', 'Parcial', 'Negativo'].includes(binocular.valorEstereo)) {
      alertasRojas.push(`Estereopsis reducida (${binocular.testEstereo}: ${binocular.valorEstereo})`);
    } else if (binocular.valorEstereo) {
      hallazgosGenerales.push(`Estereopsis ${binocular.valorEstereo}`);
    }

    // 5. Acomodación
    const aaOdNum = parseFloat(acomodacion.aaOd);
    const aaOiNum = parseFloat(acomodacion.aaOi);
    if (!Number.isNaN(aaOdNum) && aaOdNum < aaEsperadaMin) {
      alertasRojas.push(`AA OD baja (${aaOdNum.toFixed(2)} D · esperado ≥ ${aaEsperadaMin.toFixed(2)} D)`);
    }
    if (!Number.isNaN(aaOiNum) && aaOiNum < aaEsperadaMin) {
      alertasRojas.push(`AA OI baja (${aaOiNum.toFixed(2)} D · esperado ≥ ${aaEsperadaMin.toFixed(2)} D)`);
    }

    const flexOdNum = parseFloat(acomodacion.flexOd);
    const flexOiNum = parseFloat(acomodacion.flexOi);
    const flexAoNum = parseFloat(acomodacion.flexAo);
    if (!Number.isNaN(flexOdNum) && flexOdNum < 11) {
      alertasRojas.push(`Flexibilidad OD baja (${flexOdNum} cpm · esperado ≥ 11 cpm)`);
    }
    if (!Number.isNaN(flexOiNum) && flexOiNum < 11) {
      alertasRojas.push(`Flexibilidad OI baja (${flexOiNum} cpm · esperado ≥ 11 cpm)`);
    }
    if (!Number.isNaN(flexAoNum) && flexAoNum < 8) {
      alertasRojas.push(`Flexibilidad AO baja (${flexAoNum} cpm · esperado ≥ 8 cpm)`);
    }

    const arpNum = parseFloat(acomodacion.arp);
    if (!Number.isNaN(arpNum) && arpNum > -1.75) {
      alertasRojas.push(`ARP baja (${acomodacion.arp} D · normal -1.75 a -2.50 D)`);
    }
    const arnNum = parseFloat(acomodacion.arn);
    if (!Number.isNaN(arnNum) && (arnNum < 1.75 || arnNum > 2.5)) {
      alertasRojas.push(`ARN fuera de rango (${acomodacion.arn} D · normal +1.75 a +2.50 D)`);
    }

    return {
      alertasRojas,
      hallazgosGenerales,
    };
  }, [forias, convergencias, motilidad, binocular, acomodacion, aaEsperadaMin]);

  useEffect(() => {
    if (typeof onCambiarResumenBinocular === 'function') {
      onCambiarResumenBinocular(analisisClinico);
    }
  }, [analisisClinico, onCambiarResumenBinocular]);

  // Botones "Todo normal" por tarjeta
  const marcarForiasNormal = () =>
    setForias({
      lejosH: 'Orto',
      lejosV: 'Orto',
      cercaH: 'Orto',
      cercaV: 'Orto',
      tecnica: 'Cover Test Alterno',
      correccionColocada: true,
      tocado: true,
    });

  const marcarConvergenciasNormal = () =>
    setConvergencias({
      ppc: '6 cm',
      rfp: '20 / 18 / 15',
      rfn: '12 / 10 / 8',
      rfvBu: '6 / 4',
      rfvBd: '6 / 4',
      estereopsis: '40 seg.',
      tocado: true,
    });

  const marcarMotilidadNormal = () =>
    setMotilidad({
      od: { RS: '0', OI: '0', RL: '0', RM: '0', RI: '0', OS: '0' },
      oi: { OI: '0', RS: '0', RM: '0', RL: '0', OS: '0', RI: '0' },
      hirschberg: 'Centrado',
      kappa: 'Cero',
      tocado: true,
    });

  const marcarBinocularNormal = () =>
    setBinocular({
      worthLejos: '4_luces',
      worthCerca: '4_luces',
      maddoxH: 'Orto',
      maddoxV: 'Orto',
      thorington: 'Orto',
      testEstereo: 'Titmus (Mosca)',
      valorEstereo: '40"',
      tocado: true,
    });

  const marcarAcomodacionNormal = () =>
    setAcomodacion({
      metodoAA: 'Donders (acercamiento)',
      aaOd: aaEsperadaMin.toFixed(2),
      aaOi: aaEsperadaMin.toFixed(2),
      flexOd: '12',
      flexOi: '12',
      flexAo: '10',
      arp: '-2.25',
      arn: '+2.00',
      tocado: true,
    });

  const integrarBinocularEnNotas = () => {
    const partes = [
      ...analisisClinico.alertasRojas,
      ...analisisClinico.hallazgosGenerales,
    ];
    if (partes.length === 0) return;
    const linea = `Visión binocular: ${partes.join(' · ')}`;
    const limpio = safeString(notasActuales).trim();
    if (!limpio.includes(linea) && typeof onAplicarNotasClinicas === 'function') {
      onAplicarNotasClinicas(limpio ? `${limpio} • ${linea}` : linea);
    }
  };

  const tarjetas = [
    {
      id: 'forias',
      titulo: 'Forias (Cover Test)',
      completa: Boolean(forias.lejosH || forias.cercaH || forias.tocado),
      resumen:
        forias.lejosH || forias.cercaH
          ? `Lejos: ${forias.lejosH || '—'} · Cerca: ${forias.cercaH || '—'}`
          : 'Opcional · si sospechas foria o tropía',
    },
    {
      id: 'convergencias',
      titulo: 'Convergencias',
      completa: Boolean(convergencias.ppc || convergencias.rfp || convergencias.tocado),
      resumen:
        convergencias.ppc || convergencias.rfp
          ? `PPC: ${convergencias.ppc || '—'} · RFP: ${convergencias.rfp || '—'}`
          : 'Opcional · si hay fatiga de cerca o lectura',
    },
    {
      id: 'motilidad',
      titulo: 'Motilidad y alineación',
      completa: Boolean(motilidad.hirschberg || motilidad.tocado),
      resumen: motilidad.hirschberg
        ? `Hirschberg: ${motilidad.hirschberg} · Kappa: ${motilidad.kappa || 'Cero'}`
        : 'Opcional · si hay diplopía o estrabismo',
    },
    {
      id: 'binocular',
      titulo: 'Visión binocular',
      completa: Boolean(binocular.worthLejos || binocular.worthCerca || binocular.valorEstereo || binocular.tocado),
      resumen:
        binocular.worthLejos || binocular.valorEstereo
          ? `Worth: ${OPCIONES_WORTH.find((w) => w.id === binocular.worthLejos)?.interpretacion || '—'} · Estereo: ${binocular.valorEstereo || '—'}`
          : 'Opcional · Worth, Maddox y estereopsis',
    },
    {
      id: 'acomodacion',
      titulo: 'Acomodación',
      completa: Boolean(acomodacion.aaOd || acomodacion.flexOd || acomodacion.arp || acomodacion.tocado),
      resumen:
        acomodacion.aaOd || acomodacion.flexOd
          ? `AA OD ${acomodacion.aaOd || '—'} D · Flex OD ${acomodacion.flexOd || '—'} cpm`
          : 'Opcional · amplitud, flexibilidad y ARN/ARP',
    },
  ];

  const completasCount = tarjetas.filter((t) => t.completa).length;
  const testEstereoObj =
    TESTS_ESTEREOPSIS.find((t) => t.id === binocular.testEstereo) || TESTS_ESTEREOPSIS[0];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2">
        <div>
          <h3 className="text-base font-black text-slate-900">
            Visión binocular <span className="text-xs font-normal text-slate-500">(Opcional)</span>
          </h3>
          <p className="text-xs text-slate-500">
            Forias, convergencias, motilidad, Worth/estereopsis y acomodación. Los hallazgos fuera de rango se resaltan en rojo en el Resumen en vivo.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-slate-500">
            {completasCount} de 5 completadas
          </span>
          {(analisisClinico.alertasRojas.length > 0 || analisisClinico.hallazgosGenerales.length > 0) && (
            <button
              type="button"
              onClick={integrarBinocularEnNotas}
              className="px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold"
            >
              Pasar hallazgos a notas
            </button>
          )}
        </div>
      </div>

      {/* Cuadrícula de 5 tarjetas */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {tarjetas.map((card) => (
          <button
            key={card.id}
            type="button"
            onClick={() => setModalActivo(card.id)}
            className={`text-left p-4 rounded-2xl border transition flex flex-col justify-between gap-2 hover:shadow-sm ${
              card.completa
                ? 'bg-teal-50/40 border-teal-300 hover:border-teal-500'
                : 'bg-white border-slate-200 hover:border-slate-300'
            }`}
          >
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
            <p className="text-xs text-slate-600">{card.resumen}</p>
          </button>
        ))}
      </div>

      {/* MODAL 1: FORIAS (COVER TEST) */}
      {modalActivo === 'forias' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Forias (Cover Test)"
          onClick={() => setModalActivo(null)}
          className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl overflow-hidden my-auto"
          >
            <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-black text-slate-900">Forias (Cover Test)</h3>
                <p className="text-xs text-slate-500">
                  Normal: Lejos Orto–2 XP · Cerca Orto–6 XP · Vertical Orto (0 Δ).
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={marcarForiasNormal}
                  className="px-3 py-1.5 rounded-lg border border-teal-300 bg-teal-50 hover:bg-teal-100 text-teal-900 text-xs font-bold"
                >
                  Todo normal
                </button>
                <button
                  type="button"
                  onClick={() => setModalActivo(null)}
                  className="px-3.5 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold"
                >
                  Listo
                </button>
              </div>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/60 space-y-3">
                  <p className="font-black text-slate-900">Lejos (6 m)</p>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Horizontal</label>
                    <select
                      value={forias.lejosH}
                      onChange={(e) => setForias((p) => ({ ...p, lejosH: e.target.value, tocado: true }))}
                      className="w-full p-2 rounded-xl border border-slate-300 bg-white font-bold text-slate-900"
                    >
                      <option value="">— Seleccionar —</option>
                      {OPCIONES_FORIA_H.map((op) => (
                        <option key={op} value={op}>{op}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Vertical</label>
                    <select
                      value={forias.lejosV}
                      onChange={(e) => setForias((p) => ({ ...p, lejosV: e.target.value, tocado: true }))}
                      className="w-full p-2 rounded-xl border border-slate-300 bg-white font-bold text-slate-900"
                    >
                      <option value="">— Seleccionar —</option>
                      {OPCIONES_FORIA_V.map((op) => (
                        <option key={op} value={op}>{op}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/60 space-y-3">
                  <p className="font-black text-slate-900">Cerca (40 cm)</p>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Horizontal</label>
                    <select
                      value={forias.cercaH}
                      onChange={(e) => setForias((p) => ({ ...p, cercaH: e.target.value, tocado: true }))}
                      className="w-full p-2 rounded-xl border border-slate-300 bg-white font-bold text-slate-900"
                    >
                      <option value="">— Seleccionar —</option>
                      {OPCIONES_FORIA_H.map((op) => (
                        <option key={op} value={op}>{op}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Vertical</label>
                    <select
                      value={forias.cercaV}
                      onChange={(e) => setForias((p) => ({ ...p, cercaV: e.target.value, tocado: true }))}
                      className="w-full p-2 rounded-xl border border-slate-300 bg-white font-bold text-slate-900"
                    >
                      <option value="">— Seleccionar —</option>
                      {OPCIONES_FORIA_V.map((op) => (
                        <option key={op} value={op}>{op}</option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-slate-700">Técnica:</span>
                  <select
                    value={forias.tecnica}
                    onChange={(e) => setForias((p) => ({ ...p, tecnica: e.target.value, tocado: true }))}
                    className="p-2 rounded-xl border border-slate-300 bg-white font-semibold"
                  >
                    {TECNICAS_FORIA.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </div>

                <label className="inline-flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={forias.correccionColocada}
                    onChange={(e) => setForias((p) => ({ ...p, correccionColocada: e.target.checked, tocado: true }))}
                    className="accent-teal-700"
                  />
                  Corrección colocada
                </label>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: CONVERGENCIAS */}
      {modalActivo === 'convergencias' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Convergencias"
          onClick={() => setModalActivo(null)}
          className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl overflow-hidden my-auto"
          >
            <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-black text-slate-900">Convergencias</h3>
                <p className="text-xs text-slate-500">
                  PPC normal ≤ 8 cm · RFP cerca ≥ 16/14/12 Δ · RFN cerca ≥ 10/8/6 Δ · Estereopsis ≤ 60".
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={marcarConvergenciasNormal}
                  className="px-3 py-1.5 rounded-lg border border-teal-300 bg-teal-50 hover:bg-teal-100 text-teal-900 text-xs font-bold"
                >
                  Todo normal
                </button>
                <button
                  type="button"
                  onClick={() => setModalActivo(null)}
                  className="px-3.5 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold"
                >
                  Listo
                </button>
              </div>
            </div>

            <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Punto próximo de convergencia (PPC)</label>
                <select
                  value={convergencias.ppc}
                  onChange={(e) => setConvergencias((p) => ({ ...p, ppc: e.target.value, tocado: true }))}
                  className="w-full p-2.5 rounded-xl border border-slate-300 bg-slate-50 font-bold text-slate-900"
                >
                  <option value="">— Seleccionar —</option>
                  {OPCIONES_PPC.map((op) => (
                    <option key={op} value={op}>{op}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Estereopsis</label>
                <select
                  value={convergencias.estereopsis}
                  onChange={(e) => setConvergencias((p) => ({ ...p, estereopsis: e.target.value, tocado: true }))}
                  className="w-full p-2.5 rounded-xl border border-slate-300 bg-slate-50 font-bold text-slate-900"
                >
                  <option value="">— Seleccionar —</option>
                  {OPCIONES_ESTEREOPSIS_CONV.map((op) => (
                    <option key={op} value={op}>{op}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Reserva fusional positiva (Base Out)</label>
                <select
                  value={convergencias.rfp}
                  onChange={(e) => setConvergencias((p) => ({ ...p, rfp: e.target.value, tocado: true }))}
                  className="w-full p-2.5 rounded-xl border border-slate-300 bg-slate-50 font-bold text-slate-900"
                >
                  <option value="">— Seleccionar —</option>
                  {OPCIONES_RFP.map((op) => (
                    <option key={op} value={op}>{op}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Reserva fusional negativa (Base In)</label>
                <select
                  value={convergencias.rfn}
                  onChange={(e) => setConvergencias((p) => ({ ...p, rfn: e.target.value, tocado: true }))}
                  className="w-full p-2.5 rounded-xl border border-slate-300 bg-slate-50 font-bold text-slate-900"
                >
                  <option value="">— Seleccionar —</option>
                  {OPCIONES_RFN.map((op) => (
                    <option key={op} value={op}>{op}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Reserva fusional vertical (Base Up)</label>
                <select
                  value={convergencias.rfvBu}
                  onChange={(e) => setConvergencias((p) => ({ ...p, rfvBu: e.target.value, tocado: true }))}
                  className="w-full p-2.5 rounded-xl border border-slate-300 bg-slate-50 font-bold text-slate-900"
                >
                  <option value="">— Seleccionar —</option>
                  {OPCIONES_RFV.map((op) => (
                    <option key={op} value={op}>{op}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Reserva fusional vertical (Base Down)</label>
                <select
                  value={convergencias.rfvBd}
                  onChange={(e) => setConvergencias((p) => ({ ...p, rfvBd: e.target.value, tocado: true }))}
                  className="w-full p-2.5 rounded-xl border border-slate-300 bg-slate-50 font-bold text-slate-900"
                >
                  <option value="">— Seleccionar —</option>
                  {OPCIONES_RFV.map((op) => (
                    <option key={op} value={op}>{op}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: MOTILIDAD Y ALINEACIÓN */}
      {modalActivo === 'motilidad' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Motilidad y alineación"
          onClick={() => setModalActivo(null)}
          className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl overflow-hidden my-auto"
          >
            <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-black text-slate-900">Motilidad y alineación</h3>
                <p className="text-xs text-slate-500">
                  Ducciones y versiones: 0 es normal; −4 a −1 hipofunción; +1 a +4 hiperfunción.
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={marcarMotilidadNormal}
                  className="px-3 py-1.5 rounded-lg border border-teal-300 bg-teal-50 hover:bg-teal-100 text-teal-900 text-xs font-bold"
                >
                  Todo normal
                </button>
                <button
                  type="button"
                  onClick={() => setModalActivo(null)}
                  className="px-3.5 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold"
                >
                  Listo
                </button>
              </div>
            </div>

            <div className="p-5 space-y-5 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {[
                  { ojo: 'od', titulo: 'Ojo derecho (OD)', lista: MUSCULOS_OD },
                  { ojo: 'oi', titulo: 'Ojo izquierdo (OI)', lista: MUSCULOS_OI },
                ].map(({ ojo, titulo, lista }) => (
                  <div key={ojo} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2.5">
                    <p className="font-black text-slate-900 text-center">{titulo}</p>
                    <div className="grid grid-cols-2 gap-2">
                      {lista.map((musc) => {
                        const val = motilidad[ojo][musc];
                        const esNormal = val === '0';
                        return (
                          <div key={musc} className="flex items-center justify-between bg-white p-2 rounded-lg border border-slate-200">
                            <span className="font-black text-slate-800">{musc}</span>
                            <select
                              aria-label={`${titulo} ${musc}`}
                              value={val}
                              onChange={(e) =>
                                setMotilidad((prev) => ({
                                  ...prev,
                                  [ojo]: { ...prev[ojo], [musc]: e.target.value },
                                  tocado: true,
                                }))
                              }
                              className={`px-2 py-1 rounded font-mono font-bold border ${
                                esNormal
                                  ? 'border-slate-200 text-slate-800 bg-slate-50'
                                  : 'border-rose-300 text-rose-800 bg-rose-50'
                              }`}
                            >
                              {ESCALA_MOTILIDAD.map((s) => (
                                <option key={s} value={s}>{s}</option>
                              ))}
                            </select>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Test de Hirschberg (reflejos corneales)</label>
                  <div className="flex items-center gap-2">
                    <select
                      value={motilidad.hirschberg}
                      onChange={(e) => setMotilidad((p) => ({ ...p, hirschberg: e.target.value, tocado: true }))}
                      className="flex-1 p-2 rounded-xl border border-slate-300 bg-white font-bold text-slate-900"
                    >
                      <option value="">— Seleccionar —</option>
                      {OPCIONES_HIRSCHBERG.map((op) => (
                        <option key={op} value={op}>{op}</option>
                      ))}
                    </select>
                    {motilidad.hirschberg && (
                      <span
                        className={`px-2.5 py-1 rounded-full font-bold text-[11px] ${
                          motilidad.hirschberg === 'Centrado'
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : 'bg-rose-50 text-rose-800 border border-rose-200'
                        }`}
                      >
                        {motilidad.hirschberg === 'Centrado' ? 'Reflejo centrado' : `Descentrado (${motilidad.hirschberg})`}
                      </span>
                    )}
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Ángulo Kappa</label>
                  <select
                    value={motilidad.kappa}
                    onChange={(e) => setMotilidad((p) => ({ ...p, kappa: e.target.value, tocado: true }))}
                    className="w-full p-2 rounded-xl border border-slate-300 bg-white font-bold text-slate-900"
                  >
                    <option value="">— Seleccionar —</option>
                    {OPCIONES_KAPPA.map((op) => (
                      <option key={op} value={op}>{op}</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4: VISIÓN BINOCULAR (WORTH, MADDOX, THORINGTON, ESTEREOPSIS) */}
      {modalActivo === 'binocular' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Visión binocular"
          onClick={() => setModalActivo(null)}
          className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl overflow-hidden my-auto"
          >
            <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-black text-slate-900">Visión binocular</h3>
                <p className="text-xs text-slate-500">
                  Luces de Worth, Maddox, Thorington y estereopsis (Titmus/Randot normal ≤ 40–60").
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={marcarBinocularNormal}
                  className="px-3 py-1.5 rounded-lg border border-teal-300 bg-teal-50 hover:bg-teal-100 text-teal-900 text-xs font-bold"
                >
                  Todo normal
                </button>
                <button
                  type="button"
                  onClick={() => setModalActivo(null)}
                  className="px-3.5 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold"
                >
                  Listo
                </button>
              </div>
            </div>

            <div className="p-5 space-y-5 text-xs">
              {/* Luces de Worth */}
              <div className="space-y-3">
                <p className="font-black text-slate-900">Luces de Worth</p>
                {[
                  { campo: 'worthLejos', titulo: 'Lejos (6 m)' },
                  { campo: 'worthCerca', titulo: 'Cerca (40 cm)' },
                ].map(({ campo, titulo }) => {
                  const sel = OPCIONES_WORTH.find((w) => w.id === binocular[campo]);
                  return (
                    <div key={campo} className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-700">{titulo}</span>
                        {sel && (
                          <span
                            className={`font-bold text-[11px] px-2.5 py-0.5 rounded-full ${
                              sel.normal
                                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                : 'bg-rose-50 text-rose-800 border border-rose-200'
                            }`}
                          >
                            {sel.interpretacion}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {OPCIONES_WORTH.map((op) => (
                          <button
                            key={op.id}
                            type="button"
                            onClick={() => setBinocular((p) => ({ ...p, [campo]: op.id, tocado: true }))}
                            className={`px-3 py-1.5 rounded-xl font-bold border transition ${
                              binocular[campo] === op.id
                                ? op.normal
                                  ? 'bg-teal-700 text-white border-teal-700'
                                  : 'bg-rose-600 text-white border-rose-700'
                                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                            }`}
                          >
                            {op.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Maddox y Thorington */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Maddox horizontal</label>
                  <select
                    value={binocular.maddoxH}
                    onChange={(e) => setBinocular((p) => ({ ...p, maddoxH: e.target.value, tocado: true }))}
                    className="w-full p-2 rounded-xl border border-slate-300 bg-slate-50 font-bold"
                  >
                    <option value="">— Seleccionar —</option>
                    {OPCIONES_MADDOX_H.map((op) => (
                      <option key={op} value={op}>{op}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Maddox vertical</label>
                  <select
                    value={binocular.maddoxV}
                    onChange={(e) => setBinocular((p) => ({ ...p, maddoxV: e.target.value, tocado: true }))}
                    className="w-full p-2 rounded-xl border border-slate-300 bg-slate-50 font-bold"
                  >
                    <option value="">— Seleccionar —</option>
                    {OPCIONES_MADDOX_V.map((op) => (
                      <option key={op} value={op}>{op}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Thorington (cerca)</label>
                  <select
                    value={binocular.thorington}
                    onChange={(e) => setBinocular((p) => ({ ...p, thorington: e.target.value, tocado: true }))}
                    className="w-full p-2 rounded-xl border border-slate-300 bg-slate-50 font-bold"
                  >
                    <option value="">— Seleccionar —</option>
                    {OPCIONES_THORINGTON.map((op) => (
                      <option key={op} value={op}>{op}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Estereopsis */}
              <div className="pt-2 border-t border-slate-100 space-y-2">
                <p className="font-black text-slate-900">Estereopsis</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Test</label>
                    <select
                      value={binocular.testEstereo}
                      onChange={(e) =>
                        setBinocular((p) => ({
                          ...p,
                          testEstereo: e.target.value,
                          valorEstereo: '',
                          tocado: true,
                        }))
                      }
                      className="w-full p-2 rounded-xl border border-slate-300 bg-white font-bold"
                    >
                      {TESTS_ESTEREOPSIS.map((t) => (
                        <option key={t.id} value={t.id}>{t.id}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Resultado (segundos de arco)</label>
                    <select
                      value={binocular.valorEstereo}
                      onChange={(e) => setBinocular((p) => ({ ...p, valorEstereo: e.target.value, tocado: true }))}
                      className="w-full p-2 rounded-xl border border-slate-300 bg-white font-bold"
                    >
                      <option value="">— Seleccionar —</option>
                      {testEstereoObj.valores.map((v) => (
                        <option key={v} value={v}>{v}</option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 5: ACOMODACIÓN (HOFSTETTER, FLEXIBILIDAD, ARP / ARN) */}
      {modalActivo === 'acomodacion' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Acomodación"
          onClick={() => setModalActivo(null)}
          className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl overflow-hidden my-auto"
          >
            <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-black text-slate-900">Acomodación</h3>
                <p className="text-xs text-slate-500">
                  Fórmula de Hofstetter (15 − 0.25 × edad) · Flexibilidad ≥ 11 cpm monocular / ≥ 8 cpm binocular · ARP −1.75 a −2.50 D · ARN +1.75 a +2.50 D.
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={marcarAcomodacionNormal}
                  className="px-3 py-1.5 rounded-lg border border-teal-300 bg-teal-50 hover:bg-teal-100 text-teal-900 text-xs font-bold"
                >
                  Todo normal
                </button>
                <button
                  type="button"
                  onClick={() => setModalActivo(null)}
                  className="px-3.5 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold"
                >
                  Listo
                </button>
              </div>
            </div>

            <div className="p-5 space-y-5 text-xs">
              {/* 1. Amplitud de acomodación */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-black text-slate-900">1. Amplitud de acomodación</span>
                  <div className="flex items-center gap-2">
                    <span className="text-slate-600 font-semibold">Método:</span>
                    <select
                      value={acomodacion.metodoAA}
                      onChange={(e) => setAcomodacion((p) => ({ ...p, metodoAA: e.target.value, tocado: true }))}
                      className="p-1.5 rounded-lg border border-slate-300 bg-slate-50 font-bold"
                    >
                      {METODOS_AA.map((m) => (
                        <option key={m} value={m}>{m}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {[
                    { campo: 'aaOd', label: 'Ojo derecho (OD)' },
                    { campo: 'aaOi', label: 'Ojo izquierdo (OI)' },
                  ].map(({ campo, label }) => {
                    const num = parseFloat(acomodacion[campo]);
                    const baja = !Number.isNaN(num) && num < aaEsperadaMin;
                    return (
                      <div key={campo} className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-slate-800">{label}</span>
                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              step="0.25"
                              placeholder={aaEsperadaMin.toFixed(2)}
                              value={acomodacion[campo]}
                              onChange={(e) => setAcomodacion((p) => ({ ...p, [campo]: e.target.value, tocado: true }))}
                              className="w-24 p-1.5 rounded-lg border border-slate-300 bg-white text-center font-mono font-bold text-slate-900"
                            />
                            <span className="font-bold text-slate-500">D</span>
                          </div>
                        </div>
                        <p className={`text-[11px] font-bold ${baja ? 'text-rose-700' : 'text-slate-500'}`}>
                          {!Number.isNaN(num)
                            ? `${num.toFixed(2)} D · esperado ≥ ${aaEsperadaMin.toFixed(2)} D`
                            : `Esperado según edad: ≥ ${aaEsperadaMin.toFixed(2)} D`}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 2. Flexibilidad acomodativa */}
              <div className="space-y-2.5 pt-2 border-t border-slate-100">
                <span className="font-black text-slate-900 block">
                  2. Flexibilidad acomodativa (±2.00 D · ciclos por minuto)
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {[
                    { campo: 'flexOd', label: 'Ojo derecho (OD)', minEsperado: 11 },
                    { campo: 'flexOi', label: 'Ojo izquierdo (OI)', minEsperado: 11 },
                    { campo: 'flexAo', label: 'Binocular (AO)', minEsperado: 8 },
                  ].map(({ campo, label, minEsperado }) => {
                    const num = parseFloat(acomodacion[campo]);
                    const baja = !Number.isNaN(num) && num < minEsperado;
                    return (
                      <div key={campo} className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-1.5">
                        <span className="font-bold text-slate-800 block">{label}</span>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            placeholder={String(minEsperado)}
                            value={acomodacion[campo]}
                            onChange={(e) => setAcomodacion((p) => ({ ...p, [campo]: e.target.value, tocado: true }))}
                            className="w-20 p-1.5 rounded-lg border border-slate-300 bg-white text-center font-mono font-bold text-slate-900"
                          />
                          <span className="font-bold text-slate-500">cpm</span>
                        </div>
                        <p className={`text-[11px] font-bold ${baja ? 'text-rose-700' : 'text-slate-500'}`}>
                          {baja
                            ? `Baja (esperado ≥ ${minEsperado} cpm)`
                            : `Normal: ≥ ${minEsperado} cpm`}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 3. Acomodación relativa (ARP y ARN) */}
              <div className="space-y-2.5 pt-2 border-t border-slate-100">
                <span className="font-black text-slate-900 block">
                  3. Acomodación relativa (a 40 cm)
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      ARP — positiva (lentes negativos) · Normal: −1.75 a −2.50 D
                    </label>
                    <select
                      value={acomodacion.arp}
                      onChange={(e) => setAcomodacion((p) => ({ ...p, arp: e.target.value, tocado: true }))}
                      className="w-full p-2 rounded-xl border border-slate-300 bg-white font-bold"
                    >
                      <option value="">— Seleccionar —</option>
                      {OPCIONES_ARP.map((v) => (
                        <option key={v} value={v}>{v} D</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      ARN — negativa (lentes positivos) · Normal: +1.75 a +2.50 D
                    </label>
                    <select
                      value={acomodacion.arn}
                      onChange={(e) => setAcomodacion((p) => ({ ...p, arn: e.target.value, tocado: true }))}
                      className="w-full p-2 rounded-xl border border-slate-300 bg-white font-bold"
                    >
                      <option value="">— Seleccionar —</option>
                      {OPCIONES_ARN.map((v) => (
                        <option key={v} value={v}>{v} D</option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}