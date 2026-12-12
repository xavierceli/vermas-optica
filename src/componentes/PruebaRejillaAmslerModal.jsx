import { useMemo, useState } from 'react';
import { abrirReportePruebaVisual } from '../utilidades/reportePruebaVisual.js';

const TIPOS_ALTERACION_AMSLER = [
  {
    id: 'metamorfopsia',
    label: 'Líneas onduladas o torcidas (Metamorfopsia)',
    detalle: 'Metamorfopsia macular detectada',
  },
  {
    id: 'escotoma',
    label: 'Mancha borrosa, gris o zona faltante (Escotoma)',
    detalle: 'Escotoma central o paracentral detectado',
  },
  {
    id: 'micro_macro',
    label: 'Cuadros más pequeños o más grandes (Micropsia / Macropsia)',
    detalle: 'Distorsión de tamaño macular (micropsia/macropsia)',
  },
];

const CUADRANTES_AMSLER = [
  'Central (sobre el punto)',
  'Superior temporal',
  'Superior nasal',
  'Inferior temporal',
  'Inferior nasal',
  'Múltiples zonas',
];

const PREGUNTAS_AMSLER = [
  {
    id: 'puntoCentral',
    texto: 'Mira el punto negro del centro. ¿Lo ves?',
    tipoPorDefecto: 'escotoma',
    cuadrantePorDefecto: 'Central (sobre el punto)',
    falloLabel: 'No percibe el punto central (escotoma central)',
  },
  {
    id: 'cuatroEsquinas',
    texto: 'Sin dejar de mirar el punto, ¿ves las cuatro esquinas del cuadro?',
    tipoPorDefecto: 'escotoma',
    cuadrantePorDefecto: 'Múltiples zonas',
    falloLabel: 'No percibe las cuatro esquinas del cuadro (escotoma paracentral)',
  },
  {
    id: 'lineasRectas',
    texto: 'Sin dejar de mirar el punto, ¿todas las líneas se ven rectas y todos los cuadros iguales, sin manchas?',
    tipoPorDefecto: 'metamorfopsia',
    cuadrantePorDefecto: 'Central (sobre el punto)',
    falloLabel: 'Percibe distorsión de líneas o manchas',
  },
];

const estadoInicialOjo = () => ({
  puntoCentral: null,
  cuatroEsquinas: null,
  lineasRectas: null,
  tipoAlteracion: 'metamorfopsia',
  cuadrante: 'Central (sobre el punto)',
});

export default function PruebaRejillaAmslerModal({
  abierto,
  onCerrar,
  onGuardarResultado,
  pacienteNombre = '',
}) {
  const [etapa, setEtapa] = useState('bienvenida'); // 'bienvenida' | 'checklist' | 'oclusion' | 'prueba' | 'detalle_alteracion' | 'resultado'
  const [checks, setChecks] = useState({ lentes: false, brillo: false });
  const [ojoActual, setOjoActual] = useState('OD'); // 'OD' | 'OI'
  const [preguntaIdx, setPreguntaIdx] = useState(0);
  const [datosOjos, setDatosOjos] = useState({
    OD: estadoInicialOjo(),
    OI: estadoInicialOjo(),
  });

  const resumenClinico = useMemo(() => {
    const evaluarOjo = (datos) => {
      const fallos = [];
      if (datos.puntoCentral === false) fallos.push(PREGUNTAS_AMSLER[0].falloLabel);
      if (datos.cuatroEsquinas === false) fallos.push(PREGUNTAS_AMSLER[1].falloLabel);
      if (datos.lineasRectas === false) {
        const tipoObj = TIPOS_ALTERACION_AMSLER.find((t) => t.id === datos.tipoAlteracion);
        fallos.push(`${tipoObj?.detalle || 'Distorsión macular'} en zona ${datos.cuadrante}`);
      }

      const alterado = fallos.length > 0;
      const tipoObj = TIPOS_ALTERACION_AMSLER.find((t) => t.id === datos.tipoAlteracion);
      return {
        alterado,
        tipo: alterado ? tipoObj?.id || 'metamorfopsia' : 'normal',
        cuadrante: alterado ? datos.cuadrante : '',
        detalle: alterado
          ? fallos.join(' · ')
          : 'Líneas rectas, punto central visible y cuatro esquinas íntegras.',
      };
    };

    const od = evaluarOjo(datosOjos.OD);
    const oi = evaluarOjo(datosOjos.OI);
    const algunoAlterado = od.alterado || oi.alterado;

    return {
      od,
      oi,
      algunoAlterado,
      veredicto: algunoAlterado
        ? 'Alteración macular detectada — requiere evaluación prioritaria'
        : 'Sin alteraciones en ambos ojos',
      subtitulo: algunoAlterado
        ? `OD: ${od.alterado ? 'Alterado' : 'Normal'} · OI: ${oi.alterado ? 'Alterado' : 'Normal'}. Se recomienda tomografía de coherencia óptica (OCT macular) y valoración retiniana.`
        : 'No se detectaron líneas torcidas, manchas ni pérdida del punto central a 40 cm.',
    };
  }, [datosOjos]);

  if (!abierto) return null;

  const iniciarOjo = (ojo) => {
    setOjoActual(ojo);
    setPreguntaIdx(0);
    setEtapa('oclusion');
  };

  const avanzarTrasOjo = () => {
    if (ojoActual === 'OD') {
      iniciarOjo('OI');
    } else {
      setEtapa('resultado');
    }
  };

  const responderPregunta = (respuestaSi) => {
    const preg = PREGUNTAS_AMSLER[preguntaIdx];
    const actualizado = {
      ...datosOjos[ojoActual],
      [preg.id]: respuestaSi,
      ...(!respuestaSi
        ? {
            tipoAlteracion: preg.tipoPorDefecto,
            cuadrante: preg.cuadrantePorDefecto,
          }
        : {}),
    };

    setDatosOjos((prev) => ({
      ...prev,
      [ojoActual]: actualizado,
    }));

    if (preguntaIdx + 1 < PREGUNTAS_AMSLER.length) {
      setPreguntaIdx((i) => i + 1);
      return;
    }

    const huboAlgunNo =
      actualizado.puntoCentral === false ||
      actualizado.cuatroEsquinas === false ||
      actualizado.lineasRectas === false;

    if (huboAlgunNo) {
      setEtapa('detalle_alteracion');
    } else {
      avanzarTrasOjo();
    }
  };

  const abrirReporteEnNuevaVentana = () => {
    abrirReportePruebaVisual({
      tituloPrueba: 'Rejilla de Amsler',
      pacienteNombre: pacienteNombre || 'Paciente',
      alterado: resumenClinico.algunoAlterado,
      tituloVeredicto: resumenClinico.veredicto,
      subtituloVeredicto: resumenClinico.subtitulo,
      tipoVisual: 'amsler',
      datosVisuales: {
        od: resumenClinico.od,
        oi: resumenClinico.oi,
      },
      queSigue: resumenClinico.algunoAlterado
        ? 'Acudir a valoración oftalmológica / retiniana prioritaria con OCT macular para descartar edema macular, membrana epirretiniana o degeneración macular.'
        : 'Si tienes más de 50 años o diabetes, repite esta prueba en casa una vez por semana, un ojo a la vez. Si ves líneas torcidas o una mancha nueva, consulta de inmediato.',
      queEvalua:
        'La zona central de la retina (mácula, 10°–20° centrales) responsable de la visión de detalle y lectura. Ayuda a detectar signos tempranos de degeneración macular por la edad y edema macular diabético.',
      textoWhatsapp: `Hola ${pacienteNombre || ''}, resultado de Rejilla de Amsler en VER+ Óptica: OD ${resumenClinico.od.alterado ? `Alterado (${resumenClinico.od.detalle})` : 'Normal'} · OI ${resumenClinico.oi.alterado ? `Alterado (${resumenClinico.oi.detalle})` : 'Normal'}.`,
    });
  };

  const guardarYCerrar = () => {
    onGuardarResultado?.({
      od: resumenClinico.od,
      oi: resumenClinico.oi,
      alterado: resumenClinico.algunoAlterado,
      veredicto: resumenClinico.veredicto,
    });
    setDatosOjos({ OD: estadoInicialOjo(), OI: estadoInicialOjo() });
    setEtapa('bienvenida');
    onCerrar?.();
  };

  const preguntaActual = PREGUNTAS_AMSLER[preguntaIdx] || PREGUNTAS_AMSLER[0];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Prueba digital de Rejilla de Amsler"
      className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
    >
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl overflow-hidden my-auto">
        {/* Cabecera */}
        <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
          <div>
            <h3 className="text-base sm:text-lg font-black text-slate-900">
              Rejilla de Amsler (Mácula 20 × 20)
            </h3>
            <p className="text-xs text-slate-500">
              Evaluación monocular a 40 cm con corrección de cerca · Detecta metamorfopsia y escotomas
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setDatosOjos({ OD: estadoInicialOjo(), OI: estadoInicialOjo() });
              setEtapa('bienvenida');
              onCerrar?.();
            }}
            className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold"
          >
            Cerrar
          </button>
        </div>

        {/* ETAPA 1: BIENVENIDA */}
        {etapa === 'bienvenida' && (
          <div className="p-6 text-center space-y-5">
            <div className="space-y-1.5">
              <h4 className="text-xl font-black text-slate-900">
                Hola{pacienteNombre ? `, ${pacienteNombre}` : ''}
              </h4>
              <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto">
                Vas a ver una cuadrícula con un punto negro en el centro. Primero con un ojo y luego con el otro.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setEtapa('checklist')}
              className="px-7 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-sm shadow-xs"
            >
              Empezar
            </button>
          </div>
        )}

        {/* ETAPA 2: CHECKLIST */}
        {etapa === 'checklist' && (
          <div className="p-6 space-y-5 text-xs">
            <h4 className="text-base font-black text-slate-900">Antes de empezar, revisa estas dos cosas</h4>
            <div className="space-y-2.5">
              <label className="flex items-start gap-3 p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 cursor-pointer">
                <input
                  type="checkbox"
                  checked={checks.lentes}
                  onChange={(e) => setChecks((p) => ({ ...p, lentes: e.target.checked }))}
                  className="mt-0.5 accent-teal-700 w-4 h-4"
                />
                <span className="font-semibold text-slate-800">
                  Tengo puestos mis lentes para leer o progresivos (si uso).
                </span>
              </label>
              <label className="flex items-start gap-3 p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 cursor-pointer">
                <input
                  type="checkbox"
                  checked={checks.brillo}
                  onChange={(e) => setChecks((p) => ({ ...p, brillo: e.target.checked }))}
                  className="mt-0.5 accent-teal-700 w-4 h-4"
                />
                <span className="font-semibold text-slate-800">
                  Hay buena luz y subí el brillo de la pantalla.
                </span>
              </label>
            </div>
            <div className="flex justify-between items-center pt-2">
              <button
                type="button"
                onClick={() => setChecks({ lentes: true, brillo: true })}
                className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 font-bold"
              >
                Marcar todo listo
              </button>
              <button
                type="button"
                disabled={!checks.lentes || !checks.brillo}
                onClick={() => {
                  setDatosOjos({ OD: estadoInicialOjo(), OI: estadoInicialOjo() });
                  iniciarOjo('OD');
                }}
                className="px-6 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold disabled:opacity-40"
              >
                Listo, empezar
              </button>
            </div>
          </div>
        )}

        {/* ETAPA 3: INSTRUCCIÓN DE OCLUSIÓN Y DISTANCIA */}
        {etapa === 'oclusion' && (
          <div className="p-6 text-center space-y-5">
            <span className="px-3 py-1 rounded-full bg-teal-50 border border-teal-200 text-teal-900 font-black text-xs">
              {ojoActual === 'OD' ? '1 de 2 · Ojo Derecho (OD)' : '2 de 2 · Ojo Izquierdo (OI)'}
            </span>
            <h4 className="text-lg font-black text-slate-900">
              {ojoActual === 'OD'
                ? 'Tápate el ojo IZQUIERDO con la palma, sin apretarlo'
                : 'Ahora tápate el ojo DERECHO con la palma, sin apretarlo'}
            </h4>
            <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto">
              Pon la pantalla a <strong>40 cm</strong> de tu ojo (aproximadamente el largo de tu antebrazo).
            </p>
            <button
              type="button"
              onClick={() => setEtapa('prueba')}
              className="px-6 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-sm"
            >
              Ya, mostrar la cuadrícula
            </button>
          </div>
        )}

        {/* ETAPA 4: REJILLA DE AMSLER 20x20 + 3 PREGUNTAS */}
        {etapa === 'prueba' && (
          <div className="p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between text-xs">
              <span className="font-black text-teal-900">
                {ojoActual === 'OD' ? 'Ojo derecho (OD)' : 'Ojo izquierdo (OI)'} · 40 cm
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-slate-100 font-bold text-slate-700">
                Pregunta {preguntaIdx + 1} de 3
              </span>
            </div>

            {/* Cuadrícula SVG 20x20 */}
            <div className="flex justify-center">
              <svg
                viewBox="0 0 260 260"
                className="w-64 h-64 sm:w-72 sm:h-72 bg-white border-2 border-slate-400 rounded-xl shadow-inner"
              >
                {Array.from({ length: 21 }, (_, i) => {
                  const pos = 10 + i * 12;
                  const esBordeOCentro = i === 0 || i === 20 || i === 10;
                  return (
                    <g key={i}>
                      <line
                        x1={pos}
                        y1={10}
                        x2={pos}
                        y2={250}
                        stroke="#1e293b"
                        strokeWidth={esBordeOCentro ? 1.3 : 0.75}
                      />
                      <line
                        x1={10}
                        y1={pos}
                        x2={250}
                        y2={pos}
                        stroke="#1e293b"
                        strokeWidth={esBordeOCentro ? 1.3 : 0.75}
                      />
                    </g>
                  );
                })}
                <circle cx="130" cy="130" r="4.5" fill="#0f172a" />
              </svg>
            </div>

            <div className="space-y-3 text-center">
              <p className="text-xs sm:text-sm font-black text-slate-900">
                {preguntaActual.texto}
              </p>
              <div className="grid grid-cols-2 gap-3 max-w-sm mx-auto">
                <button
                  type="button"
                  onClick={() => responderPregunta(true)}
                  className="py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-black text-sm shadow-xs"
                >
                  Sí
                </button>
                <button
                  type="button"
                  onClick={() => responderPregunta(false)}
                  className="py-2.5 rounded-xl border-2 border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-900 font-black text-sm"
                >
                  No
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ETAPA 4B: ESPECIFICACIÓN DE ALTERACIÓN SI RESPONDIÓ "NO" */}
        {etapa === 'detalle_alteracion' && (
          <div className="p-6 space-y-4 text-xs">
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-900">
              <strong className="block text-sm font-black">
                Hallazgo reportado en {ojoActual === 'OD' ? 'Ojo Derecho (OD)' : 'Ojo Izquierdo (OI)'}
              </strong>
              <span>Indica qué distorsión o mancha percibió el paciente y en qué zona:</span>
            </div>

            <div className="space-y-2">
              <label className="block font-bold text-slate-800">Tipo de alteración macular:</label>
              <div className="space-y-1.5">
                {TIPOS_ALTERACION_AMSLER.map((t) => (
                  <label
                    key={t.id}
                    className="flex items-center gap-2.5 p-2.5 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer"
                  >
                    <input
                      type="radio"
                      name={`tipo-amsler-${ojoActual}`}
                      checked={datosOjos[ojoActual].tipoAlteracion === t.id}
                      onChange={() =>
                        setDatosOjos((p) => ({
                          ...p,
                          [ojoActual]: { ...p[ojoActual], tipoAlteracion: t.id },
                        }))
                      }
                      className="accent-rose-700"
                    />
                    <span className="font-semibold text-slate-900">{t.label}</span>
                  </label>
                ))}
              </div>
            </div>

            <div>
              <label className="block font-bold text-slate-800 mb-1">Zona o cuadrante afectado:</label>
              <select
                value={datosOjos[ojoActual].cuadrante}
                onChange={(e) =>
                  setDatosOjos((p) => ({
                    ...p,
                    [ojoActual]: { ...p[ojoActual], cuadrante: e.target.value },
                  }))
                }
                className="w-full p-2.5 rounded-xl border border-slate-300 bg-white font-bold text-slate-900"
              >
                {CUADRANTES_AMSLER.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={avanzarTrasOjo}
                className="px-6 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold"
              >
                {ojoActual === 'OD' ? 'Continuar con Ojo Izquierdo (OI) →' : 'Finalizar prueba'}
              </button>
            </div>
          </div>
        )}

        {/* ETAPA 5: RESULTADO Y REPORTE EN NUEVA VENTANA */}
        {etapa === 'resultado' && (
          <div className="p-6 text-center space-y-5 text-xs">
            <div className="space-y-1">
              <h4 className="text-lg font-black text-slate-900">
                ¡Listo, gracias{pacienteNombre ? ` ${pacienteNombre}` : ''}!
              </h4>
              <p className="text-slate-500">Avisa a tu optometrista que terminaste.</p>
            </div>

            <div
              className={`p-4 rounded-2xl border max-w-md mx-auto space-y-1 ${
                resumenClinico.algunoAlterado
                  ? 'bg-rose-50 border-rose-200 text-rose-900'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-950'
              }`}
            >
              <p className="font-black text-sm">
                Amsler: OD {resumenClinico.od.alterado ? 'alterado' : 'normal'} · OI{' '}
                {resumenClinico.oi.alterado ? 'alterado' : 'normal'}
              </p>
              <p className="text-[11px] opacity-90">{resumenClinico.subtitulo}</p>
            </div>

            <div className="flex flex-wrap justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={abrirReporteEnNuevaVentana}
                className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-bold"
              >
                📄 Ver reporte
              </button>
              <button
                type="button"
                onClick={guardarYCerrar}
                className="px-6 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold shadow-xs"
              >
                Listo
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}