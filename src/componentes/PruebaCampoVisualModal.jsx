import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { abrirReportePruebaVisual } from '../utilidades/reportePruebaVisual.js';

// 16 coordenadas estratégicas (en grados visuales, hasta 24°–28°) + 2 controles de mancha ciega
// xDeg > 0 = derecha en pantalla; yDeg > 0 = arriba en pantalla
const PUNTOS_BASE_CAMPO = [
  // Paracentrales (6°)
  { id: 'P1', xDeg: -6, yDeg: 6, zona: 'Superior izquierdo' },
  { id: 'P2', xDeg: 6, yDeg: 6, zona: 'Superior derecho' },
  { id: 'P3', xDeg: -6, yDeg: -6, zona: 'Inferior izquierdo' },
  { id: 'P4', xDeg: 6, yDeg: -6, zona: 'Inferior derecho' },
  // Área arqueada de Bjerrum / medios (14°)
  { id: 'P5', xDeg: -12, yDeg: 12, zona: 'Superior izquierdo' },
  { id: 'P6', xDeg: 12, yDeg: 12, zona: 'Superior derecho' },
  { id: 'P7', xDeg: -12, yDeg: -12, zona: 'Inferior izquierdo' },
  { id: 'P8', xDeg: 12, yDeg: -12, zona: 'Inferior derecho' },
  // Escalón nasal y temporal horizontal (18°–22°)
  { id: 'P9', xDeg: -20, yDeg: 4, zona: 'Superior izquierdo' },
  { id: 'P10', xDeg: -20, yDeg: -4, zona: 'Inferior izquierdo' },
  { id: 'P11', xDeg: 20, yDeg: 4, zona: 'Superior derecho' },
  { id: 'P12', xDeg: 20, yDeg: -4, zona: 'Inferior derecho' },
  // Periferia media (24°)
  { id: 'P13', xDeg: -16, yDeg: 18, zona: 'Superior izquierdo' },
  { id: 'P14', xDeg: 16, yDeg: 18, zona: 'Superior derecho' },
  { id: 'P15', xDeg: -16, yDeg: -18, zona: 'Inferior izquierdo' },
  { id: 'P16', xDeg: 16, yDeg: -18, zona: 'Inferior derecho' },
];

const barajarPuntos = (lista) => {
  const copia = [...lista];
  for (let i = copia.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copia[i], copia[j]] = [copia[j], copia[i]];
  }
  return copia;
};

const construirColaEstimulos = (ojo) => {
  // En pantalla (mirando de frente):
  // OD tiene mancha ciega temporal a la DERECHA (+15°); OI la tiene a la IZQUIERDA (-15°)
  const xManchaCiega = ojo === 'OD' ? 15 : -15;
  const puntos = barajarPuntos(PUNTOS_BASE_CAMPO).map((p) => ({
    ...p,
    esManchaCiega: false,
    intento: 1,
  }));

  const ciega1 = {
    id: 'MC1',
    xDeg: xManchaCiega,
    yDeg: -1.5,
    zona: 'Mancha ciega',
    esManchaCiega: true,
    intento: 1,
  };
  const ciega2 = {
    id: 'MC2',
    xDeg: xManchaCiega,
    yDeg: -1.5,
    zona: 'Mancha ciega',
    esManchaCiega: true,
    intento: 1,
  };

  puntos.splice(4, 0, ciega1);
  puntos.splice(12, 0, ciega2);
  return puntos;
};

export default function PruebaCampoVisualModal({
  abierto,
  onCerrar,
  onGuardarResultado,
  pacienteNombre = '',
}) {
  const [etapa, setEtapa] = useState('calibracion'); // 'calibracion' | 'oclusion' | 'prueba' | 'resultado'
  const [pxTarjeta, setPxTarjeta] = useState(290); // 85.6 mm estándar
  const [ojoActual, setOjoActual] = useState('OD'); // 'OD' | 'OI'
  const [pausado, setPausado] = useState(false);

  const [cola, setCola] = useState([]);
  const [indiceCola, setIndiceCola] = useState(0);
  const [estimuloVisible, setEstimuloVisible] = useState(false);
  const [destelloRespuesta, setDestelloRespuesta] = useState(false);

  const [resultadosOjos, setResultadosOjos] = useState({
    OD: { puntos: {}, perdidasFijacion: 0, falsosPositivos: 0 },
    OI: { puntos: {}, perdidasFijacion: 0, falsosPositivos: 0 },
  });

  const respondidoEnTurnoRef = useRef(false);
  const resultadosRef = useRef(resultadosOjos);

  useEffect(() => {
    resultadosRef.current = resultadosOjos;
  }, [resultadosOjos]);

  // Escala calibrada: 85.6 mm = pxTarjeta -> 1 mm = pxTarjeta / 85.6 px.
  // A 40 cm (400 mm), 1° visual = 400 * tan(1°) ≈ 6.98 mm.
  const pxPorGrado = useMemo(() => (pxTarjeta / 85.6) * 6.98, [pxTarjeta]);

  const estimuloActual = cola[indiceCola] || null;

  const iniciarOjo = useCallback((ojo) => {
    setOjoActual(ojo);
    setCola(construirColaEstimulos(ojo));
    setIndiceCola(0);
    setEstimuloVisible(false);
    setPausado(false);
    respondidoEnTurnoRef.current = false;
    setEtapa('oclusion');
  }, []);

  const avanzarSiguienteEstimulo = useCallback(
    (colaActual, idxActual, estadoOjoActual) => {
      const siguienteIdx = idxActual + 1;
      if (siguienteIdx < colaActual.length) {
        setIndiceCola(siguienteIdx);
        return;
      }

      // Fin de cola para el ojo actual
      setResultadosOjos((prev) => ({
        ...prev,
        [ojoActual]: estadoOjoActual,
      }));

      if (ojoActual === 'OD') {
        iniciarOjo('OI');
      } else {
        setEtapa('resultado');
      }
    },
    [ojoActual, iniciarOjo]
  );

  // Ciclo de presentación de estímulo (380 ms encendido + 970 ms ventana de respuesta)
  useEffect(() => {
    if (!abierto || etapa !== 'prueba' || pausado || !estimuloActual) return undefined;

    respondidoEnTurnoRef.current = false;

    const timerEncender = setTimeout(() => {
      setEstimuloVisible(true);
    }, 0);

    const timerApagar = setTimeout(() => {
      setEstimuloVisible(false);
    }, 380);

    const timerFinVentana = setTimeout(() => {
      setEstimuloVisible(false);
      const actualOjoData = {
        ...resultadosRef.current[ojoActual],
        puntos: { ...resultadosRef.current[ojoActual].puntos },
      };

      if (!respondidoEnTurnoRef.current && !estimuloActual.esManchaCiega) {
        if (estimuloActual.intento === 1) {
          // Primer fallo -> encola 1 único re-test supraumbral (+12 dB) en esa coordenada
          const nuevaCola = [...cola];
          nuevaCola.splice(
            Math.min(cola.length, indiceCola + 3),
            0,
            { ...estimuloActual, intento: 2 }
          );
          setCola(nuevaCola);
          avanzarSiguienteEstimulo(nuevaCola, indiceCola, actualOjoData);
          return;
        }
        // Segundo fallo confirmado -> escotoma
        actualOjoData.puntos[estimuloActual.id] = {
          ...estimuloActual,
          estado: 'escotoma',
        };
      }

      setResultadosOjos((prev) => ({
        ...prev,
        [ojoActual]: actualOjoData,
      }));
      avanzarSiguienteEstimulo(cola, indiceCola, actualOjoData);
    }, 1350);

    return () => {
      clearTimeout(timerEncender);
      clearTimeout(timerApagar);
      clearTimeout(timerFinVentana);
    };
  }, [abierto, etapa, pausado, estimuloActual, cola, indiceCola, ojoActual, avanzarSiguienteEstimulo]);

  const registrarRespuestaPaciente = useCallback(() => {
    if (!abierto || etapa !== 'prueba' || pausado || !estimuloActual) return;

    setDestelloRespuesta(true);
    setTimeout(() => setDestelloRespuesta(false), 180);

    if (respondidoEnTurnoRef.current) return;
    respondidoEnTurnoRef.current = true;

    setResultadosOjos((prev) => {
      const copiaOjo = {
        ...prev[ojoActual],
        puntos: { ...prev[ojoActual].puntos },
      };

      if (estimuloActual.esManchaCiega) {
        copiaOjo.perdidasFijacion += 1;
      } else {
        copiaOjo.puntos[estimuloActual.id] = {
          ...estimuloActual,
          estado: estimuloActual.intento === 1 ? 'visto' : 'relativo',
        };
      }

      return {
        ...prev,
        [ojoActual]: copiaOjo,
      };
    });
  }, [abierto, etapa, pausado, estimuloActual, ojoActual]);

  // Captura global de teclado (Espacio / Enter / Flechas) sin perder el foco
  useEffect(() => {
    if (!abierto || etapa !== 'prueba') return undefined;
    const onKeyDown = (e) => {
      if (e.code === 'Space' || e.key === 'Enter' || e.key.startsWith('Arrow')) {
        e.preventDefault();
        registrarRespuestaPaciente();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [abierto, etapa, registrarRespuestaPaciente]);

  const resumenClinico = useMemo(() => {
    const analizarOjo = (ojo) => {
      const data = resultadosOjos[ojo] || { puntos: {}, perdidasFijacion: 0 };
      const listaPuntos = PUNTOS_BASE_CAMPO.map(
        (base) => data.puntos[base.id] || { ...base, estado: 'visto' }
      );
      const vistos = listaPuntos.filter((p) => p.estado === 'visto').length;
      const relativos = listaPuntos.filter((p) => p.estado === 'relativo').length;
      const escotomas = listaPuntos.filter((p) => p.estado === 'escotoma');
      const alterado = escotomas.length >= 2 || (escotomas.length >= 1 && relativos >= 2);

      let detalle = '4 cuadrantes íntegros hasta 24°–28°';
      if (alterado) {
        const zonas = [...new Set(escotomas.map((e) => e.zona))].join(', ');
        detalle = `${escotomas.length} punto(s) con escotoma (${zonas}) · ${relativos} relativo(s)`;
      } else if (escotomas.length === 1 || relativos > 0) {
        detalle = `Tamizaje conservado (${vistos}/16 vistos directos, ${relativos} en re-test)`;
      }

      return {
        vistos: vistos + relativos,
        total: 16,
        escotomasCount: escotomas.length,
        perdidasFijacion: data.perdidasFijacion || 0,
        alterado,
        detalle,
        puntos: listaPuntos,
      };
    };

    const od = analizarOjo('OD');
    const oi = analizarOjo('OI');
    const algunoAlterado = od.alterado || oi.alterado;

    return {
      od,
      oi,
      algunoAlterado,
      veredicto: algunoAlterado
        ? 'Déficit campimétrico detectado — requiere campimetría computarizada umbral'
        : 'Campo visual de tamizaje dentro de límites normales',
      subtitulo: `OD: ${od.detalle} · OI: ${oi.detalle}.`,
    };
  }, [resultadosOjos]);

  if (!abierto) return null;

  const abrirReporteEnNuevaVentana = () => {
    abrirReportePruebaVisual({
      tituloPrueba: 'Campo visual (Tamizaje supraumbral 30°)',
      pacienteNombre: pacienteNombre || 'Paciente',
      alterado: resumenClinico.algunoAlterado,
      tituloVeredicto: resumenClinico.veredicto,
      subtituloVeredicto: resumenClinico.subtitulo,
      tipoVisual: 'campo',
      datosVisuales: {
        od: resumenClinico.od,
        oi: resumenClinico.oi,
      },
      queSigue: resumenClinico.algunoAlterado
        ? 'Realizar campimetría automatizada umbral (Humphrey 24-2 / Octopus) y evaluación de nervio óptico / OCT de fibras nerviosas para descartar glaucoma o compromiso de vía óptica.'
        : 'Tamizaje periférico y paracentral normal. Repetir en controles anuales o antes si aparece visión en túnel o pérdida lateral.',
      queEvalua:
        'La sensibilidad retiniana en los 4 cuadrantes hasta 24°–28° de fijación (escalón nasal, área arqueada de Bjerrum y zona paracentral) mediante estrategia supraumbral rápida.',
      textoWhatsapp: `Hola ${pacienteNombre || ''}, resultado de Campo Visual en VER+ Óptica: OD ${resumenClinico.od.vistos}/16 puntos (${resumenClinico.od.alterado ? 'Alterado' : 'Normal'}) · OI ${resumenClinico.oi.vistos}/16 puntos (${resumenClinico.oi.alterado ? 'Alterado' : 'Normal'}).`,
    });
  };

  const guardarYCerrar = () => {
    onGuardarResultado?.({
      od: resumenClinico.od,
      oi: resumenClinico.oi,
      alterado: resumenClinico.algunoAlterado,
      veredicto: resumenClinico.veredicto,
    });
    setEstimuloVisible(false);
    setEtapa('calibracion');
    onCerrar?.();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Prueba digital de campo visual"
      className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
    >
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl overflow-hidden my-auto">
        {/* Cabecera */}
        <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
          <div>
            <h3 className="text-base sm:text-lg font-black text-slate-900">
              Campo visual (Campímetro supraumbral rápido)
            </h3>
            <p className="text-xs text-slate-500">
              ~40 segundos por ojo · 16 puntos clave en 4 cuadrantes + control de mancha ciega
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setEstimuloVisible(false);
              setEtapa('calibracion');
              onCerrar?.();
            }}
            className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold"
          >
            Cerrar
          </button>
        </div>

        {/* ETAPA 1: CALIBRACIÓN EN 1 PASO */}
        {etapa === 'calibracion' && (
          <div className="p-6 space-y-5 text-xs">
            <div className="space-y-1">
              <h4 className="text-base font-black text-slate-900">Calibración rápida (1 solo paso)</h4>
              <p className="text-slate-600">
                Ajusta el rectángulo al tamaño de una tarjeta bancaria (85.6 mm) o elige el tamaño de tu pantalla para calibrar los grados visuales a <strong>40 cm</strong>:
              </p>
            </div>

            <div className="flex flex-col items-center gap-3 p-4 rounded-2xl bg-slate-50 border border-slate-200">
              <div
                style={{ width: `${pxTarjeta}px`, height: `${Math.round(pxTarjeta * 0.63)}px` }}
                className="rounded-xl bg-teal-700 text-white flex flex-col items-center justify-center shadow-md transition-all select-none"
              >
                <span className="font-black text-xs">TARJETA ESTÁNDAR</span>
                <span className="text-[10px] opacity-85">85.6 × 54 mm</span>
              </div>

              <div className="flex items-center gap-3 w-full max-w-sm">
                <button
                  type="button"
                  onClick={() => setPxTarjeta((p) => Math.max(180, p - 10))}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-black"
                >
                  −
                </button>
                <input
                  type="range"
                  min="180"
                  max="420"
                  value={pxTarjeta}
                  onChange={(e) => setPxTarjeta(Number(e.target.value))}
                  className="flex-1 accent-teal-700"
                />
                <button
                  type="button"
                  onClick={() => setPxTarjeta((p) => Math.min(420, p + 10))}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-black"
                >
                  +
                </button>
              </div>

              <div className="flex flex-wrap justify-center gap-1.5 pt-1">
                {[
                  { label: 'Tablet 10"', px: 250 },
                  { label: 'Laptop 14"', px: 290 },
                  { label: 'Laptop 15.6"', px: 315 },
                  { label: 'Monitor 24"', px: 350 },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setPxTarjeta(preset.px)}
                    className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-teal-50 text-[11px] font-bold text-slate-700"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setResultadosOjos({
                    OD: { puntos: {}, perdidasFijacion: 0, falsosPositivos: 0 },
                    OI: { puntos: {}, perdidasFijacion: 0, falsosPositivos: 0 },
                  });
                  iniciarOjo('OD');
                }}
                className="px-6 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold shadow-xs"
              >
                Continuar al examen →
              </button>
            </div>
          </div>
        )}

        {/* ETAPA 2: INSTRUCCIÓN DE OCLUSIÓN */}
        {etapa === 'oclusion' && (
          <div className="p-6 text-center space-y-5">
            <span className="px-3 py-1 rounded-full bg-teal-50 border border-teal-200 text-teal-900 font-black text-xs">
              {ojoActual === 'OD' ? '1 de 2 · Ojo Derecho (OD)' : '2 de 2 · Ojo Izquierdo (OI)'}
            </span>
            <h4 className="text-lg font-black text-slate-900">
              {ojoActual === 'OD'
                ? 'Tápate el ojo IZQUIERDO con la palma'
                : 'Ahora tápate el ojo DERECHO con la palma'}
            </h4>
            <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
              Colócate a <strong>40 cm</strong> de la pantalla. Mira <strong>fijo el punto central</strong> sin mover el ojo y pulsa <strong>Espacio</strong> o <strong>toca/haz clic</strong> en la pantalla cada vez que veas un destello lateral.
            </p>
            <button
              type="button"
              onClick={() => setEtapa('prueba')}
              className="px-7 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-sm"
            >
              Comenzar con {ojoActual}
            </button>
          </div>
        )}

        {/* ETAPA 3: LIENZO DEL CAMPÍMETRO (MOUSE, TOUCH Y TECLADO INFALIBLES) */}
        {etapa === 'prueba' && (
          <div className="p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-black text-teal-900">
                Evaluando: {ojoActual === 'OD' ? 'Ojo derecho (OD)' : 'Ojo izquierdo (OI)'}
              </span>
              <span className="text-slate-500 font-semibold">
                Estímulo {Math.min(indiceCola + 1, cola.length)} de {cola.length}
              </span>
              <button
                type="button"
                onClick={() => setPausado((p) => !p)}
                className="px-3 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 font-bold text-slate-800"
              >
                {pausado ? '▶ Reanudar' : '⏸ Pausar'}
              </button>
            </div>

            {/* Área oscura interactiva */}
            <div
              onPointerDown={(e) => {
                e.preventDefault();
                registrarRespuestaPaciente();
              }}
              role="button"
              tabIndex={0}
              aria-label="Área de respuesta del campímetro: haz clic o pulsa Espacio cuando veas un destello"
              className="relative w-full h-80 sm:h-96 rounded-2xl bg-slate-950 overflow-hidden select-none cursor-pointer flex items-center justify-center outline-none focus:ring-2 focus:ring-teal-500"
            >
              {/* Punto de fijación central */}
              <div
                className={`w-3.5 h-3.5 rounded-full transition-transform ${
                  destelloRespuesta
                    ? 'bg-emerald-400 scale-150 shadow-[0_0_14px_#34d399]'
                    : 'bg-amber-400 shadow-[0_0_8px_#fbbf24]'
                }`}
              />

              {/* Estímulo luminoso calibrado */}
              {!pausado && estimuloVisible && estimuloActual && (
                <div
                  style={{
                    transform: `translate(${Math.round(estimuloActual.xDeg * pxPorGrado)}px, ${Math.round(
                      -estimuloActual.yDeg * pxPorGrado
                    )}px)`,
                    opacity: estimuloActual.intento === 2 ? 0.95 : 0.62,
                  }}
                  className="absolute w-3.5 h-3.5 rounded-full bg-white shadow-[0_0_12px_#ffffff] pointer-events-none"
                />
              )}

              {pausado && (
                <div className="absolute inset-0 bg-slate-950/80 flex items-center justify-center text-white font-black text-sm">
                  Prueba en pausa · Pulsa «Reanudar» para continuar
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-slate-500">
                Mira siempre el punto amarillo del centro. Responde con <strong>Espacio</strong> o tocando el recuadro negro.
              </span>
              <button
                type="button"
                onClick={registrarRespuestaPaciente}
                className="px-5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold shadow-xs"
              >
                ¡Lo vi! (Espacio)
              </button>
            </div>
          </div>
        )}

        {/* ETAPA 4: RESULTADO Y REPORTE TOPOGRÁFICO */}
        {etapa === 'resultado' && (
          <div className="p-6 text-center space-y-5 text-xs">
            <div className="space-y-1">
              <h4 className="text-lg font-black text-slate-900">
                ¡Campo visual completado{pacienteNombre ? `, ${pacienteNombre}` : ''}!
              </h4>
              <p className="text-slate-500">Resultados listos para revisar o imprimir.</p>
            </div>

            <div
              className={`p-4 rounded-2xl border max-w-lg mx-auto space-y-1 ${
                resumenClinico.algunoAlterado
                  ? 'bg-rose-50 border-rose-200 text-rose-900'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-950'
              }`}
            >
              <p className="font-black text-sm">
                OD: {resumenClinico.od.vistos}/16 puntos · OI: {resumenClinico.oi.vistos}/16 puntos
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