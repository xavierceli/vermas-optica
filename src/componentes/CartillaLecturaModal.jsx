import { useEffect, useMemo, useRef, useState } from 'react';
import { safeString } from '../utilidades.js';
import {
  VARIANTES_CARTILLA_MNREAD,
  obtenerFrasesCartilla,
  calcularAumentoSugerido,
  calcularMetricasDesdeM,
  calcularMinimoMNitido,
  calcularPalabrasEstandar,
} from '../utilidades/agudezaVisual.js';
import {
  calcularFontSizeCercaPx,
  obtenerPantallaActiva,
} from '../utilidades/calibracionPantalla.js';
import CalibracionPantallaModal from './CalibracionPantallaModal.jsx';

export default function CartillaLecturaModal({
  abierto,
  onCerrar,
  onPasarAlExamen,
  pacienteNombre = '',
  formatoCercaPreferido = 'jaeger',
}) {
  const [estadoPantalla, setEstadoPantalla] = useState(() => obtenerPantallaActiva());
  const [modalCalibracionAbierto, setModalCalibracionAbierto] = useState(false);
  const [abrirAsistenteDirecto, setAbrirAsistenteDirecto] = useState(false);

  const [modoOptotipo, setModoOptotipo] = useState('texto'); // 'texto' | 'sloan'
  const [distanciaCm, setDistanciaCm] = useState(40);
  const [ojo, setOjo] = useState('OD');
  const [correccion, setCorreccion] = useState('sin_lente');
  const [contraste, setContraste] = useState('normal');
  const [inicioId, setInicioId] = useState('4M');
  const [varianteTexto, setVarianteTexto] = useState(0); // 0..4 (5 juegos de textos)

  const [etapa, setEtapa] = useState('config'); // 'config' | 'preparado' | 'leyendo' | 'errores' | 'resultado'
  const [pantallaPaciente, setPantallaPaciente] = useState(false);
  const [indiceFrase, setIndiceFrase] = useState(0); // Arranca en 4M
  const [segundosMedidos, setSegundosMedidos] = useState(0);
  const [palabrasFalladas, setPalabrasFalladas] = useState([]);
  const [corridasActuales, setCorridasActuales] = useState([]);
  const [historialSesion, setHistorialSesion] = useState([]);
  const [copiadoOk, setCopiadoOk] = useState(false);

  const inicioTiempoRef = useRef(null);
  const atajoTecladoRef = useRef(null);

  const pxPorMmActivo = estadoPantalla.pantalla?.pxPorMm || 3.78;
  const ajusteFinoActivo = estadoPantalla.pantalla?.ajusteFinoTipografico || 100;

  const limiteNitido = useMemo(
    () => calcularMinimoMNitido(pxPorMmActivo, distanciaCm),
    [pxPorMmActivo, distanciaCm]
  );

  // Escala completa: 4M -> 2M -> 1.75M -> 1.50M -> 1.25M -> 1M -> 0.75M -> 0.50M
  const frasesDisponibles = useMemo(
    () => obtenerFrasesCartilla(varianteTexto),
    [varianteTexto]
  );
  const indiceSeguro = Math.max(0, Math.min(indiceFrase, frasesDisponibles.length - 1));
  const fraseActual = frasesDisponibles[indiceSeguro] || frasesDisponibles[0];

  const textoMostrado = modoOptotipo === 'sloan' ? fraseActual.sloan : fraseActual.texto;

  const palabrasFrase = useMemo(
    () => safeString(textoMostrado).split(/\s+/).filter(Boolean),
    [textoMostrado]
  );

  const metricasActuales = useMemo(
    () => calcularMetricasDesdeM(fraseActual?.m || 1, distanciaCm),
    [fraseActual, distanciaCm]
  );

  const debajoLimiteNitido = fraseActual.m < limiteNitido.m;

  const rotarTextoCartilla = () => {
    setVarianteTexto((prev) => (prev + 1) % VARIANTES_CARTILLA_MNREAD.length);
    setPalabrasFalladas([]);
    if (etapa === 'leyendo') {
      setEtapa('preparado');
    }
  };

  const cambiarOjoConRotacion = (nuevoOjo) => {
    if (nuevoOjo !== ojo) {
      setOjo(nuevoOjo);
      setVarianteTexto((prev) => (prev + 1) % VARIANTES_CARTILLA_MNREAD.length);
    }
  };

  const cambiarCorreccionConRotacion = (nuevaCorr) => {
    if (nuevaCorr !== correccion) {
      setCorreccion(nuevaCorr);
      setVarianteTexto((prev) => (prev + 1) % VARIANTES_CARTILLA_MNREAD.length);
    }
  };

  const manejarCerrar = () => {
    setPantallaPaciente(false);
    setModalCalibracionAbierto(false);
    setEtapa('config');
    if (typeof onCerrar === 'function') onCerrar();
  };

  const seleccionarTamanoM = (tamId) => {
    setInicioId(tamId);
    const idxExacto = frasesDisponibles.findIndex((f) => f.id === tamId);
    if (idxExacto >= 0) {
      setIndiceFrase(idxExacto);
    }
    setPalabrasFalladas([]);
    if (etapa === 'leyendo') {
      setEtapa('preparado');
    }
  };

  const moverEscalon = (delta) => {
    const siguiente = Math.max(0, Math.min(frasesDisponibles.length - 1, indiceSeguro + delta));
    setIndiceFrase(siguiente);
    const destino = frasesDisponibles[siguiente];
    if (destino) setInicioId(destino.id);
    setPalabrasFalladas([]);
    if (etapa === 'leyendo') {
      setEtapa('preparado');
    }
  };

  const iniciarSecuencia = (ojoForzado) => {
    const idxExacto = frasesDisponibles.findIndex((f) => f.id === inicioId);
    const idx = idxExacto >= 0 ? idxExacto : 0;
    if (ojoForzado && ojoForzado !== ojo) {
      setOjo(ojoForzado);
      setVarianteTexto((prev) => (prev + 1) % VARIANTES_CARTILLA_MNREAD.length);
    }
    setIndiceFrase(idx);
    setCorridasActuales([]);
    setPalabrasFalladas([]);
    setSegundosMedidos(0);
    setEtapa('preparado');
  };

  const comenzarCronometro = () => {
    inicioTiempoRef.current = performance.now();
    setEtapa('leyendo');
  };

  const terminarLecturaFrase = () => {
    const ahora = performance.now();
    const inicio = inicioTiempoRef.current || ahora;
    const segundos = Math.max(0.3, (ahora - inicio) / 1000);
    setSegundosMedidos(Number(segundos.toFixed(1)));
    setPalabrasFalladas([]);
    setEtapa('errores');
  };

  const finalizarCorrida = (listaCorridas) => {
    const legibles = listaCorridas.filter((c) => c.legible && c.ppm > 0);
    const noLeyoNada = legibles.length === 0;
    const mejor = !noLeyoNada ? legibles[legibles.length - 1] : listaCorridas[0];
    const velMax = legibles.reduce((max, c) => Math.max(max, c.ppm), 0);

    const critica =
      legibles.find((c, i) => {
        const sig = legibles[i + 1];
        return sig && sig.ppm < c.ppm * 0.75;
      }) || mejor;

    const erroresUltima = mejor?.errores || 0;
    const logmarBase = mejor ? parseFloat(mejor.logmar) : 1.0;
    const logmarAjustado = (logmarBase + erroresUltima * 0.01).toFixed(2);

    const aumentoSugerido =
      !noLeyoNada && critica ? calcularAumentoSugerido(critica.m, distanciaCm) : null;

    const resumen = {
      id: `${Date.now()}_${ojo}_${correccion}`,
      ojo,
      correccion,
      distanciaCm,
      contraste,
      noLeyo: noLeyoNada,
      avSnellen: noLeyoNada ? 'No leyó' : mejor.snellen,
      avJaeger: noLeyoNada ? 'No leyó' : `${mejor.jaeger} (${mejor.metrica})`,
      avDecimal: noLeyoNada ? '—' : mejor.decimal,
      avLogmar: noLeyoNada ? '—' : logmarAjustado,
      velocidadMax: velMax.toFixed(1),
      letraCritica: noLeyoNada ? '—' : `${critica.jaeger} (${critica.metrica})`,
      aumentoSugerido,
      detalles: listaCorridas,
    };

    setHistorialSesion((prev) => [
      resumen,
      ...prev.filter((h) => !(h.ojo === ojo && h.correccion === correccion)),
    ]);
    setPantallaPaciente(false);
    setEtapa('resultado');
  };

  const registrarNoLeidaYFinalizar = () => {
    const metricas = calcularMetricasDesdeM(fraseActual.m, distanciaCm);
    const registro = {
      id: fraseActual.id,
      m: fraseActual.m,
      jaeger: metricas.jaeger,
      metrica: metricas.metrica,
      snellen: metricas.snellen,
      decimal: metricas.decimal,
      logmar: metricas.logmar,
      segundos: 0,
      errores: palabrasFrase.length,
      ppm: 0,
      legible: false,
    };
    const listaFinal = [...corridasActuales.filter((c) => c.id !== fraseActual.id), registro];
    setCorridasActuales(listaFinal);
    finalizarCorrida(listaFinal);
  };

  const confirmarErroresYSeguir = (forzarFin = false) => {
    const erroresCount = palabrasFalladas.length;
    const palabrasStd = calcularPalabrasEstandar(textoMostrado);
    const palabrasValidas = Math.max(0, palabrasStd - erroresCount);
    const ppm = segundosMedidos > 0 ? (palabrasValidas / segundosMedidos) * 60 : 0;
    const metricas = calcularMetricasDesdeM(fraseActual.m, distanciaCm);

    const registro = {
      id: fraseActual.id,
      m: fraseActual.m,
      jaeger: metricas.jaeger,
      metrica: metricas.metrica,
      snellen: metricas.snellen,
      decimal: metricas.decimal,
      logmar: metricas.logmar,
      segundos: segundosMedidos,
      errores: erroresCount,
      ppm: Number(ppm.toFixed(1)),
      legible: palabrasValidas > 0 && erroresCount < palabrasFrase.length,
    };

    const listaActualizada = [...corridasActuales.filter((c) => c.id !== fraseActual.id), registro];
    setCorridasActuales(listaActualizada);

    const siguienteIdx = indiceSeguro + 1;
    if (forzarFin || !registro.legible || siguienteIdx >= frasesDisponibles.length) {
      finalizarCorrida(listaActualizada);
      return;
    }

    setIndiceFrase(siguienteIdx);
    const siguienteFrase = frasesDisponibles[siguienteIdx];
    if (siguienteFrase) setInicioId(siguienteFrase.id);
    setPalabrasFalladas([]);
    setSegundosMedidos(0);
    setEtapa('preparado');
  };

  useEffect(() => {
    atajoTecladoRef.current = (e) => {
      if (modalCalibracionAbierto) return;
      if (e.code !== 'Space') return;
      const tag = safeString(e.target?.tagName).toUpperCase();
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      if (etapa === 'preparado') {
        e.preventDefault();
        comenzarCronometro();
      } else if (etapa === 'leyendo') {
        e.preventDefault();
        terminarLecturaFrase();
      } else if (etapa === 'errores') {
        e.preventDefault();
        confirmarErroresYSeguir(false);
      }
    };
  });

  useEffect(() => {
    if (!abierto) return undefined;
    const listener = (e) => atajoTecladoRef.current?.(e);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, [abierto]);

  const togglePalabraError = (idx) => {
    setPalabrasFalladas((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
    );
  };

  const resumenActual = historialSesion[0] || null;
  const maxPpmGrafico = useMemo(() => {
    if (!resumenActual) return 100;
    const maxVal = resumenActual.detalles.reduce((m, d) => Math.max(m, d.ppm || 0), 0);
    return Math.max(100, maxVal);
  }, [resumenActual]);

  const textoCopia = useMemo(() => {
    if (!resumenActual) return '';
    const etiquetaCorr = resumenActual.correccion === 'con_lente' ? 'con lente' : 'sin lente';
    if (resumenActual.noLeyo) {
      return `Cartilla de lectura (${resumenActual.ojo} ${etiquetaCorr} a ${resumenActual.distanciaCm} cm): no leyó.`;
    }
    return `Cartilla de lectura (${resumenActual.ojo} ${etiquetaCorr} a ${resumenActual.distanciaCm} cm): AV lectura ${resumenActual.avJaeger} / ${resumenActual.avSnellen} (Decimal ${resumenActual.avDecimal} · LogMAR ${resumenActual.avLogmar}), velocidad máx. ${resumenActual.velocidadMax} ppm, letra crítica ${resumenActual.letraCritica}${resumenActual.aumentoSugerido ? `, aumento sugerido ${resumenActual.aumentoSugerido}` : ''}.`;
  }, [resumenActual]);

  const copiarResultado = async () => {
    if (!textoCopia) return;
    try {
      await navigator.clipboard.writeText(textoCopia);
      setCopiadoOk(true);
      setTimeout(() => setCopiadoOk(false), 2000);
    } catch {
      /* silencioso */
    }
  };

  if (!abierto) return null;

  const tamanoPx = calcularFontSizeCercaPx(
    fraseActual.m,
    pxPorMmActivo,
    modoOptotipo,
    ajusteFinoActivo
  );
  const claseTipografia =
    modoOptotipo === 'sloan'
      ? 'font-sans font-bold tracking-[0.35em] uppercase'
      : "font-['Times_New_Roman',Times,serif]";

  const mostrarPantallaPaciente = abierto && pantallaPaciente;
  const instruccionOjo =
    ojo === 'OD' ? 'tapando el izquierdo' : ojo === 'OI' ? 'tapando el derecho' : 'con ambos ojos';
  const totalVariantes = VARIANTES_CARTILLA_MNREAD.length;

  if (mostrarPantallaPaciente && (etapa === 'preparado' || etapa === 'leyendo' || etapa === 'errores')) {
    return (
      <div className="fixed inset-0 z-50 bg-white flex flex-col justify-between p-4 sm:p-10">
        <div className="space-y-2 border-b border-slate-100 pb-3 text-xs">
          <div className="flex flex-wrap justify-between items-center gap-2 text-slate-600">
            <span className="font-bold text-slate-900">
              {ojo} · {fraseActual.jaeger} ({fraseActual.metrica} = {metricasActuales.alturaMm} mm) · {metricasActuales.snellen} ({metricasActuales.snellen6}) · Dec {metricasActuales.decimal} · LogMAR {metricasActuales.logmar} a {distanciaCm} cm
            </span>

            <div className="flex flex-wrap items-center gap-1.5">
              {/* Botón para rotar entre las 5 variantes de texto */}
              <button
                type="button"
                onClick={rotarTextoCartilla}
                title="Cambiar a otro texto distinto para evitar que el paciente lo memorice"
                className="px-2.5 py-1 rounded-lg border border-teal-300 bg-teal-50 hover:bg-teal-100 text-teal-900 font-bold text-[11px]"
              >
                ↻ Texto {varianteTexto + 1}/{totalVariantes}
              </button>

              {/* Selector de distancia rápido */}
              <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200">
                {[33, 40, 50].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDistanciaCm(d)}
                    className={`px-2 py-0.5 rounded-md font-bold text-[11px] ${
                      distanciaCm === d ? 'bg-slate-900 text-white' : 'text-slate-600'
                    }`}
                  >
                    {d} cm
                  </button>
                ))}
              </div>

              {/* Tipo de optotipo */}
              <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200">
                {[
                  { id: 'texto', label: 'Texto' },
                  { id: 'sloan', label: 'Sloan' },
                ].map((op) => (
                  <button
                    key={op.id}
                    type="button"
                    onClick={() => setModoOptotipo(op.id)}
                    className={`px-2 py-0.5 rounded-md font-bold text-[11px] ${
                      modoOptotipo === op.id ? 'bg-slate-900 text-white' : 'text-slate-600'
                    }`}
                  >
                    {op.label}
                  </button>
                ))}
              </div>

              {/* Contraste */}
              <button
                type="button"
                onClick={() => setContraste((c) => (c === 'normal' ? 'bajo' : 'normal'))}
                className={`px-2.5 py-1 rounded-lg border font-bold text-[11px] ${
                  contraste === 'bajo'
                    ? 'bg-amber-100 border-amber-300 text-amber-900'
                    : 'bg-white border-slate-200 text-slate-700'
                }`}
              >
                {contraste === 'bajo' ? 'Contraste 20%' : 'Contraste 100%'}
              </button>

              <button
                type="button"
                onClick={() => setPantallaPaciente(false)}
                className="px-3 py-1 rounded-lg border border-slate-300 text-slate-700 font-bold hover:bg-slate-100"
              >
                Salir de pantalla paciente
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1">
              {frasesDisponibles.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => seleccionarTamanoM(f.id)}
                  className={`px-2 py-0.5 rounded-md font-bold border text-[11px] ${
                    fraseActual.id === f.id
                      ? 'bg-teal-700 text-white border-teal-700'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {f.id}
                </button>
              ))}
            </div>

            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={() => moverEscalon(-1)}
                disabled={indiceSeguro === 0}
                className="px-2.5 py-0.5 rounded-md border border-slate-300 bg-white text-slate-700 font-bold text-[11px] disabled:opacity-40"
              >
                + Grande
              </button>
              <button
                type="button"
                onClick={() => moverEscalon(1)}
                disabled={indiceSeguro >= frasesDisponibles.length - 1}
                className="px-2.5 py-0.5 rounded-md border border-slate-300 bg-white text-slate-700 font-bold text-[11px] disabled:opacity-40"
              >
                − Chica
              </button>
            </div>
          </div>
        </div>

        <div className="my-auto max-w-4xl mx-auto text-center px-4">
          {etapa === 'preparado' && (
            <p className="text-sm text-slate-500 font-medium">
              Listo para mostrar {fraseActual.jaeger} ({fraseActual.metrica} · {metricasActuales.alturaMm} mm) · Texto {varianteTexto + 1} de {totalVariantes} · Pulsa <strong>Empezar</strong> o barra espaciadora
            </p>
          )}
          {etapa === 'leyendo' && (
            <p
              style={{ fontSize: `${tamanoPx}px`, lineHeight: 1.45 }}
              className={`${claseTipografia} transition-all duration-150 ${
                contraste === 'bajo' ? 'text-slate-400' : 'text-slate-950'
              }`}
            >
              {textoMostrado}
            </p>
          )}
          {etapa === 'errores' && (
            <div className="space-y-4">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                Toca las palabras o letras que falló ({segundosMedidos} s)
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                {palabrasFrase.map((pal, idx) => {
                  const fallada = palabrasFalladas.includes(idx);
                  return (
                    <button
                      key={`${pal}_${idx}`}
                      type="button"
                      onClick={() => togglePalabraError(idx)}
                      className={`px-3 py-1.5 rounded-xl text-base font-bold border transition ${
                        fallada
                          ? 'bg-rose-600 text-white border-rose-700'
                          : 'bg-slate-50 text-slate-900 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {pal}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-wrap justify-center gap-3">
          {etapa === 'preparado' && (
            <button
              type="button"
              onClick={comenzarCronometro}
              className="px-6 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-sm"
            >
              ▶ Empezar
            </button>
          )}
          {etapa === 'leyendo' && (
            <>
              <button
                type="button"
                onClick={terminarLecturaFrase}
                className="px-6 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm"
              >
                ✓ Terminó
              </button>
              <button
                type="button"
                onClick={registrarNoLeidaYFinalizar}
                className="px-4 py-2.5 rounded-xl border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-800 font-bold text-sm"
              >
                No puede leerla
              </button>
            </>
          )}
          {etapa === 'errores' && (
            <>
              <button
                type="button"
                onClick={() => confirmarErroresYSeguir(false)}
                className="px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-sm"
              >
                Siguiente · {palabrasFalladas.length === 0 ? 'sin errores' : `${palabrasFalladas.length} error(es)`}
              </button>
              <button
                type="button"
                onClick={registrarNoLeidaYFinalizar}
                className="px-4 py-2.5 rounded-xl border border-rose-300 bg-rose-50 text-rose-800 font-bold text-sm hover:bg-rose-100"
              >
                No leyó ninguna
              </button>
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Cartilla de lectura"
        className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
      >
        <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl overflow-hidden my-auto">
          <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base sm:text-lg font-black text-slate-900">📖 Cartilla de lectura cercana</h3>
              <p className="text-xs text-slate-500">
                {pacienteNombre ? `Paciente: ${pacienteNombre} · ` : ''}Calibración física (1M = 1.454 mm · 5 textos rotativos · Jaeger J1+–J14 · Decimal · LogMAR)
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setAbrirAsistenteDirecto(false);
                  setModalCalibracionAbierto(true);
                }}
                className="px-3 py-1.5 rounded-lg border border-teal-300 bg-teal-50 hover:bg-teal-100 text-teal-900 text-xs font-bold"
              >
                📏 Pantallas ({estadoPantalla.pantalla?.nombre}: {pxPorMmActivo.toFixed(2)} px/mm · {ajusteFinoActivo}%)
              </button>
              <button
                type="button"
                onClick={manejarCerrar}
                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold"
              >
                Cerrar
              </button>
            </div>
          </div>

          {estadoPantalla.entornoCambio && (
            <div className="px-5 py-2.5 bg-amber-50 border-b border-amber-200 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-amber-950 font-semibold">
                Esta pantalla cambió desde que se calibró (otro monitor o zoom). Los tamaños pueden no ser exactos.
              </span>
              <button
                type="button"
                onClick={() => {
                  setAbrirAsistenteDirecto(true);
                  setModalCalibracionAbierto(true);
                }}
                className="px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold"
              >
                Recalibrar
              </button>
            </div>
          )}

          {/* Barra superior de parámetros */}
          <div className="px-5 py-3 bg-slate-50/60 border-b border-slate-200 space-y-2.5 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
              <div>
                <span className="block text-[11px] font-bold text-slate-600 mb-1">Distancia</span>
                <div className="flex gap-1">
                  {[33, 40, 50].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDistanciaCm(d)}
                      className={`flex-1 py-1.5 rounded-lg font-bold border ${
                        distanciaCm === d
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-200'
                      }`}
                    >
                      {d} cm
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="block text-[11px] font-bold text-slate-600 mb-1">Ojo</span>
                <div className="flex gap-1">
                  {['OD', 'OI', 'AO'].map((op) => (
                    <button
                      key={op}
                      type="button"
                      onClick={() => cambiarOjoConRotacion(op)}
                      className={`flex-1 py-1.5 rounded-lg font-bold border ${
                        ojo === op
                          ? 'bg-teal-700 text-white border-teal-700'
                          : 'bg-white text-slate-700 border-slate-200'
                      }`}
                    >
                      {op}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="block text-[11px] font-bold text-slate-600 mb-1">Corrección</span>
                <div className="flex gap-1">
                  {[
                    { id: 'con_lente', label: 'Con lente' },
                    { id: 'sin_lente', label: 'Sin lente' },
                  ].map((op) => (
                    <button
                      key={op.id}
                      type="button"
                      onClick={() => cambiarCorreccionConRotacion(op.id)}
                      className={`flex-1 py-1.5 rounded-lg font-bold border text-[11px] ${
                        correccion === op.id
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-200'
                      }`}
                    >
                      {op.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="block text-[11px] font-bold text-slate-600 mb-1">Contraste</span>
                <div className="flex gap-1">
                  {[
                    { id: 'normal', label: 'Normal' },
                    { id: 'bajo', label: 'Bajo 20%' },
                  ].map((op) => (
                    <button
                      key={op.id}
                      type="button"
                      onClick={() => setContraste(op.id)}
                      className={`flex-1 py-1.5 rounded-lg font-bold border text-[11px] ${
                        contraste === op.id
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-200'
                      }`}
                    >
                      {op.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="block text-[11px] font-bold text-slate-600 mb-1">Optotipo</span>
                <div className="flex gap-1">
                  {[
                    { id: 'texto', label: 'Texto' },
                    { id: 'sloan', label: 'Sloan' },
                  ].map((op) => (
                    <button
                      key={op.id}
                      type="button"
                      onClick={() => setModoOptotipo(op.id)}
                      className={`flex-1 py-1.5 rounded-lg font-bold border text-[11px] ${
                        modoOptotipo === op.id
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-200'
                      }`}
                    >
                      {op.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap items-center gap-1">
                <span className="text-[11px] font-bold text-slate-600 mr-1">Tamaño:</span>
                {frasesDisponibles.map((f) => {
                  const activo = fraseActual.id === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => seleccionarTamanoM(f.id)}
                      className={`px-2 py-0.5 rounded-md font-bold border text-[11px] transition-colors ${
                        activo
                          ? 'bg-teal-700 text-white border-teal-700'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {f.id}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {/* Selector directo de las 5 variantes de texto + botón rotar */}
                <div className="inline-flex items-center gap-1 bg-white border border-slate-200 rounded-lg p-0.5">
                  <span className="text-[10px] font-bold text-slate-500 px-1.5">Texto:</span>
                  {VARIANTES_CARTILLA_MNREAD.map((_, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setVarianteTexto(idx);
                        setPalabrasFalladas([]);
                        if (etapa === 'leyendo') setEtapa('preparado');
                      }}
                      title={`Cargar variante de texto ${idx + 1}`}
                      className={`w-5 h-5 rounded text-[10px] font-black transition ${
                        varianteTexto === idx
                          ? 'bg-teal-700 text-white'
                          : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {idx + 1}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={rotarTextoCartilla}
                    title="Siguiente variante de texto"
                    className="px-2 py-0.5 rounded bg-teal-50 hover:bg-teal-100 text-teal-900 font-bold text-[10px]"
                  >
                    ↻ Cambiar
                  </button>
                </div>

                {(etapa === 'preparado' || etapa === 'leyendo') && (
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => moverEscalon(-1)}
                      disabled={indiceSeguro === 0}
                      className="px-2 py-0.5 rounded-md border border-slate-300 bg-white text-slate-700 font-bold text-[11px] disabled:opacity-40"
                    >
                      + Grande
                    </button>
                    <button
                      type="button"
                      onClick={() => moverEscalon(1)}
                      disabled={indiceSeguro >= frasesDisponibles.length - 1}
                      className="px-2 py-0.5 rounded-md border border-slate-300 bg-white text-slate-700 font-bold text-[11px] disabled:opacity-40"
                    >
                      − Chica
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="p-5 space-y-4">
            {etapa === 'config' && (
              <div className="space-y-4">
                <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 text-xs text-blue-900 flex flex-wrap justify-between items-center gap-2">
                  <span>
                    Escala activa: <strong>{fraseActual.jaeger} ({fraseActual.metrica})</strong> ={' '}
                    <strong>{metricasActuales.alturaMm} mm</strong> físicos ({tamanoPx} px CSS · Texto {varianteTexto + 1}/{totalVariantes}).
                  </span>
                  {debajoLimiteNitido && (
                    <span className="text-amber-800 font-semibold">
                      Nota: por debajo de {limiteNitido.metrica} los trazos son muy finos para este DPI, pero el tamaño sigue escalando.
                    </span>
                  )}
                </div>

                <div className="p-5 rounded-2xl border border-dashed border-slate-300 bg-slate-50/60 text-center min-h-[130px] flex flex-col justify-center">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                    Vista previa calibrada ({fraseActual.jaeger} · {fraseActual.metrica} · {metricasActuales.alturaMm} mm · {metricasActuales.snellen} / {metricasActuales.snellen6} · Dec {metricasActuales.decimal} · LogMAR {metricasActuales.logmar} a {distanciaCm} cm)
                  </span>
                  <p
                    style={{ fontSize: `${tamanoPx}px`, lineHeight: 1.45 }}
                    className={`${claseTipografia} transition-all duration-150 ${
                      contraste === 'bajo' ? 'text-slate-400' : 'text-slate-900'
                    }`}
                  >
                    {textoMostrado}
                  </p>
                </div>

                <div className="flex flex-wrap justify-between items-center gap-2 pt-2">
                  <span className="text-[11px] text-slate-500">
                    Mide <strong>2.0M (2.91 mm)</strong> o <strong>1.0M (1.45 mm)</strong> con regla si deseas comprobar la calibración física.
                  </span>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        iniciarSecuencia();
                        setPantallaPaciente(true);
                      }}
                      className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-bold text-xs"
                    >
                      🖥️ Pantalla del paciente
                    </button>
                    <button
                      type="button"
                      onClick={() => iniciarSecuencia()}
                      className="px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-xs shadow-sm"
                    >
                      Preparar cartilla
                    </button>
                  </div>
                </div>
              </div>
            )}

            {(etapa === 'preparado' || etapa === 'leyendo') && (
              <div className="space-y-4">
                <div className="flex flex-wrap justify-between items-center gap-2 text-xs">
                  <span className="px-2.5 py-1 rounded-full bg-slate-100 border border-slate-200 font-bold text-slate-800">
                    {fraseActual.jaeger} ({fraseActual.metrica}) · Altura: {metricasActuales.alturaMm} mm · LogMAR {metricasActuales.logmar}
                  </span>
                  <span className="font-semibold text-slate-600">
                    {metricasActuales.snellen} ({metricasActuales.snellen6}) · Dec {metricasActuales.decimal} a {distanciaCm} cm · paso {indiceSeguro + 1} de {frasesDisponibles.length}
                  </span>
                </div>

                <div className="p-6 rounded-2xl border border-slate-200 bg-slate-50 min-h-[160px] flex items-center justify-center text-center">
                  {etapa === 'preparado' ? (
                    <p className="text-xs sm:text-sm text-slate-600 max-w-lg leading-relaxed">
                      El escalón <strong>{fraseActual.jaeger} ({fraseActual.metrica} · {metricasActuales.alturaMm} mm)</strong> está listo al tocar <strong>«Empezar»</strong> (Texto {varianteTexto + 1}/{totalVariantes}). Pídele al paciente que lo lea en voz alta a{' '}
                      <strong>{distanciaCm} cm</strong>,{' '}
                      <strong>{correccion === 'con_lente' ? 'con su lente' : 'sin lente'}</strong>,{' '}
                      <strong>{instruccionOjo}</strong>.
                    </p>
                  ) : (
                    <p
                      style={{ fontSize: `${tamanoPx}px`, lineHeight: 1.45 }}
                      className={`${claseTipografia} transition-all duration-150 ${
                        contraste === 'bajo' ? 'text-slate-400' : 'text-slate-950'
                      }`}
                    >
                      {textoMostrado}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap justify-between items-center gap-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setPantallaPaciente(true)}
                      className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs"
                    >
                      🖥️ Pantalla del paciente
                    </button>
                    <button
                      type="button"
                      onClick={rotarTextoCartilla}
                      className="px-3 py-2 rounded-xl border border-teal-300 bg-teal-50 hover:bg-teal-100 text-teal-900 font-bold text-xs"
                    >
                      ↻ Otro texto ({varianteTexto + 1}/{totalVariantes})
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {etapa === 'preparado' ? (
                      <button
                        type="button"
                        onClick={comenzarCronometro}
                        className="px-6 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-xs shadow-sm"
                      >
                        ▶ Empezar
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={registrarNoLeidaYFinalizar}
                          className="px-3.5 py-2 rounded-xl border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-800 font-bold text-xs"
                        >
                          No puede leerla
                        </button>
                        <button
                          type="button"
                          onClick={terminarLecturaFrase}
                          className="px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs"
                        >
                          ✓ Terminó
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            )}

            {etapa === 'errores' && (
              <div className="space-y-4">
                <div className="flex justify-between items-center text-xs">
                  <span className="font-black text-slate-900">
                    Toca las palabras o letras que falló ({segundosMedidos} s)
                  </span>
                  <span className="text-slate-500">
                    {fraseActual.jaeger} ({fraseActual.metrica}) · {palabrasFalladas.length} marcada(s)
                  </span>
                </div>

                <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50 flex flex-wrap gap-2">
                  {palabrasFrase.map((pal, idx) => {
                    const fallada = palabrasFalladas.includes(idx);
                    return (
                      <button
                        key={`${pal}_${idx}`}
                        type="button"
                        onClick={() => togglePalabraError(idx)}
                        className={`px-3 py-1.5 rounded-xl text-sm font-bold border transition ${
                          fallada
                            ? 'bg-rose-600 text-white border-rose-700'
                            : 'bg-white text-slate-900 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {pal}
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap justify-between items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPantallaPaciente(true)}
                    className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs"
                  >
                    🖥️ Pantalla del paciente
                  </button>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={registrarNoLeidaYFinalizar}
                      className="px-3.5 py-2 rounded-xl border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-800 font-bold text-xs"
                    >
                      No leyó ninguna
                    </button>
                    <button
                      type="button"
                      onClick={() => confirmarErroresYSeguir(false)}
                      className="px-5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-xs"
                    >
                      Siguiente · {palabrasFalladas.length === 0 ? 'sin errores' : `${palabrasFalladas.length} error(es)`}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {etapa === 'resultado' && resumenActual && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  <div className="bg-teal-50 border border-teal-200 rounded-xl p-3">
                    <span className="text-teal-800 font-semibold block">Agudeza de lectura ({resumenActual.ojo})</span>
                    {resumenActual.noLeyo ? (
                      <strong className="text-lg font-black text-rose-700">No leyó</strong>
                    ) : (
                      <>
                        <strong className="text-base font-black text-teal-950 block">
                          {resumenActual.avJaeger} · {resumenActual.avSnellen}
                        </strong>
                        <span className="text-[11px] text-teal-800 font-semibold">
                          Decimal {resumenActual.avDecimal} · LogMAR {resumenActual.avLogmar}
                        </span>
                      </>
                    )}
                  </div>

                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                    <span className="text-slate-600 font-semibold block">Velocidad máxima</span>
                    <strong className="text-lg font-black text-slate-900">{resumenActual.velocidadMax} ppm</strong>
                  </div>

                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                    <span className="text-slate-600 font-semibold block">Letra crítica</span>
                    <strong className="text-lg font-black text-slate-900">{resumenActual.letraCritica}</strong>
                  </div>

                  <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-3">
                    <span className="text-amber-900 font-semibold block">Add sugerida (para 1.0M)</span>
                    <strong className="text-lg font-black text-amber-950">
                      {resumenActual.aumentoSugerido || 'No requiere'}
                    </strong>
                    <span className="block text-[10px] text-amber-800">
                      Referencia Richmond Chart para 1.00M
                    </span>
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-2 text-xs">
                  <p className="font-bold text-slate-800">Velocidad por tamaño de letra</p>
                  {resumenActual.detalles.map((d) => {
                    const ancho = d.legible ? Math.max(6, Math.round((d.ppm / maxPpmGrafico) * 100)) : 0;
                    return (
                      <div key={d.id} className="grid grid-cols-12 items-center gap-2">
                        <span className="col-span-3 sm:col-span-2 font-bold text-slate-800">
                          {d.jaeger} ({d.metrica})
                        </span>
                        <div className="col-span-6 sm:col-span-7 bg-slate-100 h-4 rounded-full overflow-hidden">
                          {d.legible && (
                            <div
                              style={{ width: `${ancho}%` }}
                              className="h-full bg-teal-600 rounded-full transition-all"
                            />
                          )}
                        </div>
                        <span className="col-span-3 text-right font-semibold text-slate-700">
                          {d.legible ? `${d.ppm} ppm · ${d.errores} err.` : 'No leída'}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {historialSesion.length > 0 && (
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-1 text-xs">
                    <p className="font-bold text-slate-700">Corridas de esta sesión:</p>
                    {historialSesion.map((h) => (
                      <p key={h.id} className="text-slate-600">
                        • <strong>{h.ojo}</strong> ({h.correccion === 'con_lente' ? 'con lente' : 'sin lente'} a {h.distanciaCm} cm):{' '}
                        {h.noLeyo ? (
                          <strong>no leyó</strong>
                        ) : (
                          <>
                            <strong>{h.avJaeger}</strong> · {h.avSnellen} (Dec {h.avDecimal} · LogMAR {h.avLogmar}), {h.velocidadMax} ppm
                          </>
                        )}
                      </p>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap justify-between items-center gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setEtapa('config')}
                    className="px-3.5 py-2 rounded-xl border border-slate-300 text-slate-700 font-bold text-xs hover:bg-slate-50"
                  >
                    Empezar de nuevo
                  </button>

                  <div className="flex flex-wrap gap-2">
                    {resumenActual.ojo === 'OD' && (
                      <button
                        type="button"
                        onClick={() => iniciarSecuencia('OI')}
                        className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs"
                      >
                        Seguir con OI →
                      </button>
                    )}
                    {resumenActual.ojo === 'OI' && (
                      <button
                        type="button"
                        onClick={() => iniciarSecuencia('AO')}
                        className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs"
                      >
                        Seguir con AO →
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={copiarResultado}
                      className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-bold text-xs"
                    >
                      {copiadoOk ? '✓ Copiado' : '📋 Copiar resultado'}
                    </button>
                    {typeof onPasarAlExamen === 'function' && (
                      <button
                        type="button"
                        onClick={() => onPasarAlExamen(historialSesion, formatoCercaPreferido)}
                        className="px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-xs"
                      >
                        Pasar al examen
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <CalibracionPantallaModal
        abierto={modalCalibracionAbierto}
        iniciarEnAsistente={abrirAsistenteDirecto}
        onCerrar={() => setModalCalibracionAbierto(false)}
        onPantallaSeleccionada={() => setEstadoPantalla(obtenerPantallaActiva())}
      />
    </>
  );
}