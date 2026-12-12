import { useEffect, useMemo, useState } from 'react';
import { safeString } from '../utilidades.js';
import { abrirReportePruebaVisual } from '../utilidades/reportePruebaVisual.js';

const LETRAS_SLOAN = ['C', 'D', 'H', 'K', 'N', 'O', 'V', 'Z'];

// Escalones Pelli-Robson en pasos de 0.15 log CS (0.00 a 2.25 log CS)
const NIVELES_CONTRASTE = Array.from({ length: 16 }, (_, idx) => {
  const logCs = Number((idx * 0.15).toFixed(2));
  const contrasteFrac = Math.pow(10, -logCs);
  const contrastePct = Number((contrasteFrac * 100).toFixed(logCs >= 1.5 ? 2 : 1));
  const canal = Math.max(0, Math.min(254, Math.round(255 * (1 - contrasteFrac))));
  const hex = `#${canal.toString(16).padStart(2, '0').repeat(3)}`;
  return {
    indice: idx,
    logCs,
    contrastePct,
    colorHex: hex,
  };
});

const SECUENCIA_OJOS = [
  { id: 'OD', titulo: 'Ojo Derecho (OD)', instruccion: 'Tapa el ojo izquierdo del paciente' },
  { id: 'OI', titulo: 'Ojo Izquierdo (OI)', instruccion: 'Tapa el ojo derecho del paciente' },
  { id: 'AO', titulo: 'Ambos Ojos (AO)', instruccion: 'Destapa ambos ojos (binocular)' },
];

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

const elegirLetraDistinta = (anterior = '') => {
  const candidatas = LETRAS_SLOAN.filter((l) => l !== anterior);
  return candidatas[Math.floor(Math.random() * candidatas.length)] || 'H';
};

export default function PruebaSensibilidadContrasteModal({
  abierto,
  onCerrar,
  onGuardarResultado,
  pacienteNombre = '',
}) {
  const [etapa, setEtapa] = useState('preparacion'); // 'preparacion' | 'prueba' | 'reporte'
  const [checks, setChecks] = useState({
    brillo: false,
    filtroAzul: false,
    distancia: false,
  });

  const [pasoOjoIdx, setPasoOjoIdx] = useState(0);
  const [nivelIdx, setNivelIdx] = useState(0);
  const [letraActual, setLetraActual] = useState(() => elegirLetraDistinta());
  const [fallosConsecutivos, setFallosConsecutivos] = useState(0);
  const [ultimoAciertoNivelIdx, setUltimoAciertoNivelIdx] = useState(null);
  const [resultadosPorOjo, setResultadosPorOjo] = useState({});

  const ojoActualObj = SECUENCIA_OJOS[pasoOjoIdx] || SECUENCIA_OJOS[0];
  const nivelActualObj = NIVELES_CONTRASTE[nivelIdx] || NIVELES_CONTRASTE[0];
  const todosChecksListos = checks.brillo && checks.filtroAzul && checks.distancia;

  const iniciarPrueba = () => {
    setPasoOjoIdx(0);
    setNivelIdx(0);
    setLetraActual(elegirLetraDistinta());
    setFallosConsecutivos(0);
    setUltimoAciertoNivelIdx(null);
    setResultadosPorOjo({});
    setEtapa('prueba');
  };

  const finalizarOjoActual = (idxFinalAcierto) => {
    const nivelSuperado =
      idxFinalAcierto !== null && idxFinalAcierto >= 0
        ? NIVELES_CONTRASTE[idxFinalAcierto]
        : null;
    const logCs = nivelSuperado ? nivelSuperado.logCs : 0.0;
    const contrastePct = nivelSuperado ? nivelSuperado.contrastePct : 100;
    const clasif = clasificarSensibilidadContraste(logCs);

    const nuevoRegistro = {
      ojo: ojoActualObj.id,
      logCs: logCs.toFixed(2),
      logCsNum: logCs,
      contrastePct,
      estado: clasif.estado,
      alterado: clasif.alterado,
      detalle: clasif.detalle,
    };

    const mapaActualizado = {
      ...resultadosPorOjo,
      [ojoActualObj.id]: nuevoRegistro,
    };
    setResultadosPorOjo(mapaActualizado);

    if (pasoOjoIdx + 1 < SECUENCIA_OJOS.length) {
      setPasoOjoIdx((p) => p + 1);
      setNivelIdx(0);
      setLetraActual((prev) => elegirLetraDistinta(prev));
      setFallosConsecutivos(0);
      setUltimoAciertoNivelIdx(null);
    } else {
      setEtapa('reporte');
    }
  };

  const manejarRespuestaLetra = (letraElegida) => {
    const acerto = letraElegida === letraActual;

    if (acerto) {
      const nuevoAcierto = nivelIdx;
      setUltimoAciertoNivelIdx(nuevoAcierto);
      setFallosConsecutivos(0);
      if (nivelIdx + 1 >= NIVELES_CONTRASTE.length) {
        finalizarOjoActual(nuevoAcierto);
        return;
      }
      setNivelIdx((n) => n + 1);
      setLetraActual((prev) => elegirLetraDistinta(prev));
      return;
    }

    const nuevosFallos = fallosConsecutivos + 1;
    if (nuevosFallos >= 2 || letraElegida === 'NO_VE') {
      finalizarOjoActual(ultimoAciertoNivelIdx);
      return;
    }

    setFallosConsecutivos(nuevosFallos);
    setLetraActual((prev) => elegirLetraDistinta(prev));
  };

  useEffect(() => {
    if (!abierto || etapa !== 'prueba') return undefined;
    const onKeyDown = (e) => {
      const tecla = safeString(e.key).toUpperCase();
      if (LETRAS_SLOAN.includes(tecla)) {
        e.preventDefault();
        manejarRespuestaLetra(tecla);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const resumenReporte = useMemo(() => {
    const od = resultadosPorOjo.OD;
    const oi = resultadosPorOjo.OI;
    const ao = resultadosPorOjo.AO;
    const algunoAlterado = Boolean(od?.alterado || oi?.alterado || ao?.alterado);
    const linea = [
      od ? `OD ${od.logCs} log CS (${od.estado})` : '',
      oi ? `OI ${oi.logCs} log CS (${oi.estado})` : '',
      ao ? `AO ${ao.logCs} log CS (${ao.estado})` : '',
    ]
      .filter(Boolean)
      .join(' · ');

    return {
      od,
      oi,
      ao,
      algunoAlterado,
      linea,
      textoCompleto: `Sensibilidad al contraste (Pelli-Robson 40 cm): ${linea}.`,
    };
  }, [resultadosPorOjo]);

  if (!abierto) return null;

  const abrirReporteEnNuevaVentana = () => {
    const filas = [resumenReporte.od, resumenReporte.oi, resumenReporte.ao]
      .filter(Boolean)
      .map((item) => ({
        ojo: item.ojo,
        valor: `${item.logCs} log CS (${item.contrastePct}%)`,
        referencia: 'Normal ≥ 1.80 log CS',
        estado: item.estado,
        alterado: item.alterado,
      }));

    abrirReportePruebaVisual({
      tituloPrueba: 'Sensibilidad al contraste (Pelli-Robson)',
      pacienteNombre: pacienteNombre || 'Paciente',
      alterado: resumenReporte.algunoAlterado,
      tituloVeredicto: resumenReporte.algunoAlterado
        ? 'Reducción en la sensibilidad al contraste detectada'
        : 'Sensibilidad al contraste dentro de rango normal',
      subtituloVeredicto: resumenReporte.linea,
      tipoVisual: 'tabla',
      datosVisuales: { filas },
      queSigue: resumenReporte.algunoAlterado
        ? 'Evaluar transparencia de medios (cristalino / catarata incipiente), película lagrimal, superficie ocular o salud retiniana/glaucoma y considerar filtros antirreflejo de alto contraste para conducción nocturna.'
        : 'Sensibilidad al contraste conservada para lectura, conducción nocturna y ambientes con baja iluminación.',
      queEvalua:
        'La capacidad del sistema visual para distinguir letras de bajo contraste sobre fondo claro (escala logarítmica Pelli-Robson de 0.00 a 2.25 log CS a 40 cm).',
      textoWhatsapp: `Hola ${pacienteNombre || ''}, resultado de Sensibilidad al Contraste en VER+ Óptica: ${resumenReporte.linea}.`,
    });
  };

  const confirmarYGuardar = () => {
    if (typeof onGuardarResultado === 'function') {
      onGuardarResultado({
        od: resumenReporte.od,
        oi: resumenReporte.oi,
        ao: resumenReporte.ao,
        alterado: resumenReporte.algunoAlterado,
        resumenTexto: resumenReporte.textoCompleto,
      });
    }
    setEtapa('preparacion');
    onCerrar?.();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Prueba digital de sensibilidad al contraste"
      className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
    >
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl overflow-hidden my-auto">
        {/* Cabecera */}
        <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-base sm:text-lg font-black text-slate-900">
              Sensibilidad al contraste (Pelli-Robson)
            </h3>
            <p className="text-xs text-slate-500">
              {pacienteNombre ? `Paciente: ${pacienteNombre} · ` : ''}Escala logarítmica 0.00 a 2.25 log CS · Normal ≥ 1.80 log CS
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setEtapa('preparacion');
              onCerrar?.();
            }}
            className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold"
          >
            Cerrar
          </button>
        </div>

        {/* ETAPA 1: CHECKLIST PREVIO */}
        {etapa === 'preparacion' && (
          <div className="p-5 sm:p-6 space-y-5 text-xs">
            <div className="bg-blue-50 border border-blue-200 rounded-xl p-3.5 text-blue-950 space-y-1">
              <p className="font-black text-sm">Antes de iniciar la prueba digital</p>
              <p>
                Verifica estas 3 condiciones para que el umbral de contraste (log CS) sea clínicamente fiable:
              </p>
            </div>

            <div className="space-y-2.5">
              {[
                {
                  key: 'brillo',
                  titulo: 'Brillo de pantalla al máximo (100%)',
                  desc: 'Evita pantallas atenuadas por ahorro de batería.',
                },
                {
                  key: 'filtroAzul',
                  titulo: 'Modo nocturno / filtro de luz azul apagado',
                  desc: 'El tinte cálido altera los grises tenues de bajo contraste.',
                },
                {
                  key: 'distancia',
                  titulo: 'Distancia a 40 cm con su corrección de cerca',
                  desc: 'Si el paciente usa lentes para lectura o progresivos, debe tenerlos puestos.',
                },
              ].map((item) => (
                <label
                  key={item.key}
                  className="flex items-start gap-3 p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-slate-100/70 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={checks[item.key]}
                    onChange={(e) =>
                      setChecks((prev) => ({ ...prev, [item.key]: e.target.checked }))
                    }
                    className="mt-0.5 accent-teal-700 w-4 h-4"
                  />
                  <span>
                    <strong className="text-slate-900 block text-xs">{item.titulo}</strong>
                    <span className="text-slate-500">{item.desc}</span>
                  </span>
                </label>
              ))}
            </div>

            <div className="flex flex-wrap justify-between items-center gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setChecks({ brillo: true, filtroAzul: true, distancia: true })}
                className="px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-bold"
              >
                Marcar todo listo
              </button>
              <button
                type="button"
                disabled={!todosChecksListos}
                onClick={iniciarPrueba}
                className="px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold shadow-xs disabled:opacity-40"
              >
                ▶ Comenzar prueba (OD → OI → AO)
              </button>
            </div>
          </div>
        )}

        {/* ETAPA 2: EJECUCIÓN INTERACTIVA */}
        {etapa === 'prueba' && (
          <div className="p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="px-3 py-1 rounded-full bg-teal-50 border border-teal-200 font-black text-teal-900">
                Paso {pasoOjoIdx + 1} de {SECUENCIA_OJOS.length} · {ojoActualObj.titulo}
              </span>
              <span className="text-slate-600 font-semibold">{ojoActualObj.instruccion}</span>
              <span className="font-mono font-bold text-slate-700">
                Nivel: {nivelActualObj.logCs.toFixed(2)} log CS ({nivelActualObj.contrastePct}%)
              </span>
            </div>

            {/* Lienzo blanco puro con optotipo Sloan */}
            <div className="bg-white border-2 border-slate-200 rounded-2xl h-56 flex flex-col items-center justify-center select-none relative">
              <span
                style={{ color: nivelActualObj.colorHex }}
                className="font-sans font-extrabold text-7xl sm:text-8xl leading-none tracking-normal"
              >
                {letraActual}
              </span>
              {fallosConsecutivos === 1 && (
                <span className="absolute bottom-3 text-[11px] font-bold text-amber-700 bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-200">
                  Segundo intento en este nivel de contraste
                </span>
              )}
            </div>

            {/* Teclado de 8 letras Sloan + No la veo */}
            <div className="space-y-2">
              <p className="text-center text-xs font-bold text-slate-600">
                Selecciona la letra que indica el paciente (o usa el teclado):
              </p>
              <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
                {LETRAS_SLOAN.map((letra) => (
                  <button
                    key={letra}
                    type="button"
                    onClick={() => manejarRespuestaLetra(letra)}
                    className="py-3 rounded-xl border border-slate-300 bg-slate-50 hover:bg-teal-700 hover:text-white hover:border-teal-700 font-black text-base text-slate-900 transition"
                  >
                    {letra}
                  </button>
                ))}
              </div>
              <div className="flex justify-center pt-1">
                <button
                  type="button"
                  onClick={() => manejarRespuestaLetra('NO_VE')}
                  className="px-5 py-2 rounded-xl border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-800 font-bold text-xs"
                >
                  No la veo (finalizar {ojoActualObj.id})
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ETAPA 3: REPORTE CLÍNICO */}
        {etapa === 'reporte' && (
          <div className="p-5 sm:p-6 space-y-5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-base font-black text-slate-900">
                Reporte de Sensibilidad al Contraste
              </h4>
              <span
                className={`px-3 py-1 rounded-full font-black text-xs ${
                  resumenReporte.algunoAlterado
                    ? 'bg-rose-100 text-rose-800 border border-rose-200'
                    : 'bg-emerald-100 text-emerald-900 border border-emerald-200'
                }`}
              >
                {resumenReporte.algunoAlterado ? '⚠️ Hallazgo alterado' : '✅ Dentro de rango normal'}
              </span>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-center border-collapse">
                <thead className="bg-slate-50 border-b text-[11px] text-slate-600 uppercase">
                  <tr>
                    <th className="p-2.5 border-r">Evaluación</th>
                    <th className="p-2.5 border-r">Sensibilidad (log CS)</th>
                    <th className="p-2.5 border-r">Contraste umbral</th>
                    <th className="p-2.5">Interpretación</th>
                  </tr>
                </thead>
                <tbody>
                  {[resumenReporte.od, resumenReporte.oi, resumenReporte.ao]
                    .filter(Boolean)
                    .map((item) => (
                      <tr key={item.ojo} className="border-b last:border-b-0">
                        <td className="p-2.5 border-r font-black bg-slate-50">{item.ojo}</td>
                        <td className="p-2.5 border-r font-mono font-black text-sm text-slate-900">
                          {item.logCs} log CS
                        </td>
                        <td className="p-2.5 border-r font-mono text-slate-700">
                          {item.contrastePct}%
                        </td>
                        <td className="p-2.5">
                          <span
                            className={`px-2.5 py-0.5 rounded-full font-bold text-[11px] ${
                              item.alterado
                                ? 'bg-rose-50 text-rose-800 border border-rose-200'
                                : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            }`}
                          >
                            {item.estado}
                          </span>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-slate-700 space-y-1">
              <p className="font-bold text-slate-900">Valores de referencia (Pelli-Robson):</p>
              <p>• <strong>Normal:</strong> ≥ 1.80 log CS · <strong>Reducción leve:</strong> 1.50 – 1.65 log CS · <strong>Moderada:</strong> 1.05 – 1.35 log CS · <strong>Severa:</strong> &lt; 1.00 log CS.</p>
            </div>

            <div className="flex flex-wrap justify-between items-center gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={iniciarPrueba}
                className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-bold"
              >
                Repetir prueba
              </button>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={abrirReporteEnNuevaVentana}
                  className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-bold"
                >
                  📄 Ver reporte
                </button>
                <button
                  type="button"
                  onClick={confirmarYGuardar}
                  className="px-5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold shadow-xs"
                >
                  Listo
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}