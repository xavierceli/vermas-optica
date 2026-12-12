import { useMemo, useState } from 'react';
import { abrirReportePruebaVisual } from '../utilidades/reportePruebaVisual.js';

const PREGUNTAS_OJO_SECO = [
  '1. ¿Sientes los ojos secos o resecos?',
  '2. ¿Te arden o te pican los ojos?',
  '3. ¿Sientes arenilla o como si tuvieras algo dentro del ojo?',
  '4. ¿Se te ponen rojos los ojos?',
  '5. ¿Te lloran los ojos sin razón?',
  '6. ¿Ves borroso un momento y mejora al parpadear?',
  '7. ¿Se te cansan los ojos frente al celular, la computadora o la tele?',
  '8. ¿Te molestan los ojos con el viento, el aire acondicionado o el ventilador?',
  '9. ¿Amaneces con los ojos secos o pegados?',
  '10. ¿Usas gotas para aliviar los ojos?',
];

const OPCIONES_FRECUENCIA = [
  { val: 0, label: 'Nunca', desc: '0 días en la semana' },
  { val: 1, label: 'Casi nunca', desc: '1 día a la semana' },
  { val: 2, label: 'A veces', desc: '2 a 3 días a la semana' },
  { val: 3, label: 'Seguido', desc: '4 a 5 días a la semana' },
  { val: 4, label: 'Siempre', desc: 'Todos los días' },
];

export default function PruebaOjoSecoModal({
  abierto,
  onCerrar,
  onGuardarResultado,
  pacienteNombre = '',
}) {
  const [etapa, setEtapa] = useState('bienvenida'); // 'bienvenida' | 'pregunta' | 'resultado'
  const [preguntaIdx, setPreguntaIdx] = useState(0);
  const [respuestas, setRespuestas] = useState(() => Array(PREGUNTAS_OJO_SECO.length).fill(null));

  const resumenClinico = useMemo(() => {
    const suma = respuestas.reduce((acc, v) => acc + (typeof v === 'number' ? v : 0), 0);
    const puntaje = Math.round((suma / (PREGUNTAS_OJO_SECO.length * 4)) * 100);

    let grado = 'Normal';
    let alterado = false;
    let subtitulo = 'Sin síntomas significativos de ojo seco en la última semana (0–12 puntos).';

    if (puntaje >= 50) {
      grado = 'Síntomas severos de ojo seco';
      alterado = true;
      subtitulo = `${puntaje}/100 puntos · Alta carga sintomática. Se recomienda evaluación de película lagrimal (TBUT, Schirmer, tinción corneal y glándulas de Meibomio).`;
    } else if (puntaje >= 23) {
      grado = 'Síntomas moderados de ojo seco';
      alterado = true;
      subtitulo = `${puntaje}/100 puntos · Molestias frecuentes de superficie ocular. Evaluar estabilidad lagrimal e higiene palpebral.`;
    } else if (puntaje >= 13) {
      grado = 'Síntomas leves de ojo seco';
      alterado = true;
      subtitulo = `${puntaje}/100 puntos · Síntomas leves asociados a pantallas o ambiente seco. Sugerir pausas visuales y lubricación ocular.`;
    }

    const detallePreguntas = PREGUNTAS_OJO_SECO.map((preg, idx) => {
      const val = respuestas[idx];
      const op = OPCIONES_FRECUENCIA.find((o) => o.val === val);
      return {
        pregunta: preg,
        valor: typeof val === 'number' ? val : 0,
        respuestaLabel: op ? op.label : 'Sin respuesta',
      };
    });

    return {
      puntaje,
      grado,
      alterado,
      subtitulo,
      detallePreguntas,
    };
  }, [respuestas]);

  if (!abierto) return null;

  const escucharTexto = (texto) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(texto);
    utter.lang = 'es-ES';
    utter.rate = 0.96;
    window.speechSynthesis.speak(utter);
  };

  const responderActual = (valor) => {
    const copia = [...respuestas];
    copia[preguntaIdx] = valor;
    setRespuestas(copia);

    if (preguntaIdx + 1 < PREGUNTAS_OJO_SECO.length) {
      setPreguntaIdx((i) => i + 1);
    } else {
      setEtapa('resultado');
    }
  };

  const abrirReporteEnNuevaVentana = () => {
    abrirReportePruebaVisual({
      tituloPrueba: 'Cuestionario de Ojo Seco (Superficie Ocular)',
      pacienteNombre: pacienteNombre || 'Paciente',
      alterado: resumenClinico.alterado,
      tituloVeredicto: `${resumenClinico.grado} (${resumenClinico.puntaje}/100)`,
      subtituloVeredicto: resumenClinico.subtitulo,
      tipoVisual: 'ojo_seco',
      datosVisuales: {
        puntaje: resumenClinico.puntaje,
        preguntas: resumenClinico.detallePreguntas,
      },
      queSigue: resumenClinico.alterado
        ? 'Complementar en consulta con tiempo de ruptura lagrimal (TBUT), test de Schirmer I y evaluación de glándulas de Meibomio para definir tratamiento lubricante personalizado.'
        : 'Mantener parpadeo consciente frente a pantallas (regla 20-20-20) y buena hidratación ambiental.',
      queEvalua:
        'La frecuencia de síntomas de sequedad, ardor, sensación de cuerpo extraño, fluctuación visual al parpadear y fatiga ocular durante la última semana (escala estandarizada 0–100 puntos; normal ≤ 12).',
      textoWhatsapp: `Hola ${pacienteNombre || ''}, resultado del Cuestionario de Ojo Seco en VER+ Óptica: ${resumenClinico.puntaje}/100 puntos (${resumenClinico.grado}).`,
    });
  };

  const guardarYCerrar = () => {
    onGuardarResultado?.({
      puntaje: resumenClinico.puntaje,
      grado: resumenClinico.grado,
      alterado: resumenClinico.alterado,
      detallePreguntas: resumenClinico.detallePreguntas,
    });
    setRespuestas(Array(PREGUNTAS_OJO_SECO.length).fill(null));
    setPreguntaIdx(0);
    setEtapa('bienvenida');
    onCerrar?.();
  };

  const preguntaActual = PREGUNTAS_OJO_SECO[preguntaIdx] || PREGUNTAS_OJO_SECO[0];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Cuestionario digital de ojo seco"
      className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
    >
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl overflow-hidden my-auto">
        {/* Cabecera */}
        <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
          <div>
            <h3 className="text-base sm:text-lg font-black text-slate-900">
              Cuestionario de Ojo Seco
            </h3>
            <p className="text-xs text-slate-500">
              10 preguntas · Escala 0 a 100 puntos · Normal ≤ 12 puntos
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setRespuestas(Array(PREGUNTAS_OJO_SECO.length).fill(null));
              setPreguntaIdx(0);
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
                Responde estas 10 preguntas pensando en cómo sentiste tus ojos durante <strong>la última semana</strong>. Toma menos de 1 minuto.
              </p>
            </div>
            <div className="flex justify-center gap-2.5">
              <button
                type="button"
                onClick={() =>
                  escucharTexto(
                    `Hola ${pacienteNombre || ''}. Responde estas 10 preguntas pensando en cómo sentiste tus ojos durante la última semana.`
                  )
                }
                className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs"
              >
                🔊 Escuchar
              </button>
              <button
                type="button"
                onClick={() => {
                  setPreguntaIdx(0);
                  setEtapa('pregunta');
                }}
                className="px-7 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-sm shadow-xs"
              >
                Empezar
              </button>
            </div>
          </div>
        )}

        {/* ETAPA 2: PREGUNTAS 1 A 10 */}
        {etapa === 'pregunta' && (
          <div className="p-5 sm:p-6 space-y-5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-black text-teal-900">En la última semana...</span>
              <span className="px-2.5 py-0.5 rounded-full bg-slate-100 font-bold text-slate-700">
                Pregunta {preguntaIdx + 1} de {PREGUNTAS_OJO_SECO.length}
              </span>
            </div>

            {/* Barra de progreso */}
            <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
              <div
                style={{ width: `${((preguntaIdx + 1) / PREGUNTAS_OJO_SECO.length) * 100}%` }}
                className="h-full bg-teal-600 transition-all"
              />
            </div>

            <div className="flex items-start justify-between gap-2">
              <h4 className="text-base sm:text-lg font-black text-slate-900 leading-snug">
                {preguntaActual}
              </h4>
              <button
                type="button"
                onClick={() => escucharTexto(preguntaActual)}
                title="Escuchar pregunta"
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700 shrink-0"
              >
                🔊
              </button>
            </div>

            <div className="space-y-2">
              {OPCIONES_FRECUENCIA.map((op) => {
                const seleccionada = respuestas[preguntaIdx] === op.val;
                return (
                  <button
                    key={op.val}
                    type="button"
                    onClick={() => responderActual(op.val)}
                    className={`w-full p-3.5 rounded-2xl border-2 text-left flex items-center justify-between transition ${
                      seleccionada
                        ? 'border-teal-600 bg-teal-50/80 text-teal-950'
                        : 'border-slate-200 bg-white hover:border-teal-400 hover:bg-slate-50 text-slate-900'
                    }`}
                  >
                    <div>
                      <strong className="block text-sm font-black">{op.label}</strong>
                      <span className="text-[11px] text-slate-500">{op.desc}</span>
                    </div>
                    <span className="text-xs font-mono font-bold text-slate-400">{op.val} pts</span>
                  </button>
                );
              })}
            </div>

            <div className="flex justify-between items-center pt-1">
              <button
                type="button"
                disabled={preguntaIdx === 0}
                onClick={() => setPreguntaIdx((i) => Math.max(0, i - 1))}
                className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs disabled:opacity-40"
              >
                ← Anterior
              </button>
              <span className="text-[11px] text-slate-400">Pulsa una opción para avanzar</span>
            </div>
          </div>
        )}

        {/* ETAPA 3: RESULTADO Y REPORTE EN NUEVA VENTANA */}
        {etapa === 'resultado' && (
          <div className="p-6 text-center space-y-5 text-xs">
            <div className="space-y-1">
              <h4 className="text-lg font-black text-slate-900">
                ¡Gracias{pacienteNombre ? `, ${pacienteNombre}` : ''}!
              </h4>
              <p className="text-slate-500">Avisa a tu optometrista que terminaste.</p>
            </div>

            <div
              className={`p-4 rounded-2xl border max-w-md mx-auto space-y-1 ${
                resumenClinico.alterado
                  ? 'bg-rose-50 border-rose-200 text-rose-900'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-950'
              }`}
            >
              <p className="font-black text-sm">
                Ojo seco: {resumenClinico.puntaje}/100 ({resumenClinico.grado})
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