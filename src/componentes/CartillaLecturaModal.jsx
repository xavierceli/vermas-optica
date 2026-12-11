import { useEffect, useMemo, useRef, useState } from 'react';
import { safeString } from '../utilidades.js';
import {
  FRASES_CARTILLA_MNREAD,
  calcularAumentoSugerido,
  calcularMetricasDesdeM,
  calcularMinimoMNitido,
  calcularPalabrasEstandar,
} from '../utilidades/agudezaVisual.js';

const STORAGE_CALIBRACION_PX_MM = 'vermas_calibracion_px_mm';
const PX_POR_MM_CSS_BASE = 96 / 25.4; // ~3.7795 px CSS por mm estándar

const PERFILES_PANTALLA = [
  { id: 'calibrada_usuario', label: 'Mi pantalla calibrada (tarjeta 85.6 mm)', pxPorMm: PX_POR_MM_CSS_BASE },
  { id: 'monitor_estandar', label: 'Monitor estándar (96 PPI · 3.8 px/mm)', pxPorMm: 3.8 },
  { id: 'laptop_fhd', label: 'Laptop Full HD (110 PPI · 4.3 px/mm)', pxPorMm: 4.3 },
  { id: 'tablet_alta', label: 'Tablet / Celular calibrado (260 PPI · 10.2 px/mm)', pxPorMm: 10.2 },
];

const leerCalibracionGuardada = () => {
  try {
    const val = parseFloat(localStorage.getItem(STORAGE_CALIBRACION_PX_MM));
    return !Number.isNaN(val) && val >= 2 && val <= 15 ? val : PX_POR_MM_CSS_BASE;
  } catch {
    return PX_POR_MM_CSS_BASE;
  }
};

export default function CartillaLecturaModal({
  abierto,
  onCerrar,
  onPasarAlExamen,
  pacienteNombre = '',
  formatoCercaPreferido = 'jaeger',
}) {
  const [perfilPantallaId, setPerfilPantallaId] = useState('calibrada_usuario');
  const [pxPorMmCalibrado, setPxPorMmCalibrado] = useState(leerCalibracionGuardada);
  const [calibrandoTarjeta, setCalibrandoTarjeta] = useState(false);
  const [anchoTarjetaPx, setAnchoTarjetaPx] = useState(() => Math.round(85.6 * leerCalibracionGuardada()));

  const [distanciaCm, setDistanciaCm] = useState(40);
  const [ojo, setOjo] = useState('OD');
  const [correccion, setCorreccion] = useState('sin_lente');
  const [contraste, setContraste] = useState('normal');
  const [inicioId, setInicioId] = useState('4M');

  const [etapa, setEtapa] = useState('config'); // 'config' | 'preparado' | 'leyendo' | 'errores' | 'resultado'
  const [pantallaPaciente, setPantallaPaciente] = useState(false);
  const [indiceFrase, setIndiceFrase] = useState(0);
  const [segundosMedidos, setSegundosMedidos] = useState(0);
  const [palabrasFalladas, setPalabrasFalladas] = useState([]);
  const [corridasActuales, setCorridasActuales] = useState([]);
  const [historialSesion, setHistorialSesion] = useState([]);
  const [copiadoOk, setCopiadoOk] = useState(false);

  const inicioTiempoRef = useRef(null);

  const pxPorMmActivo = useMemo(() => {
    if (perfilPantallaId === 'calibrada_usuario') return pxPorMmCalibrado;
    const perfil = PERFILES_PANTALLA.find((p) => p.id === perfilPantallaId);
    return perfil ? perfil.pxPorMm : PX_POR_MM_CSS_BASE;
  }, [perfilPantallaId, pxPorMmCalibrado]);

  const limiteNitido = useMemo(
    () => calcularMinimoMNitido(pxPorMmActivo, distanciaCm),
    [pxPorMmActivo, distanciaCm]
  );

  const frasesDisponibles = useMemo(() => {
    const filtradas = FRASES_CARTILLA_MNREAD.filter((f) => f.m >= limiteNitido.m);
    return filtradas.length > 0 ? filtradas : FRASES_CARTILLA_MNREAD.slice(0, 7);
  }, [limiteNitido.m]);

  const indiceSeguro = Math.min(indiceFrase, Math.max(0, frasesDisponibles.length - 1));
  const fraseActual = frasesDisponibles[indiceSeguro] || frasesDisponibles[0];

  const palabrasFrase = useMemo(
    () => safeString(fraseActual?.texto).split(/\s+/).filter(Boolean),
    [fraseActual]
  );

  const metricasActuales = useMemo(
    () => calcularMetricasDesdeM(fraseActual?.m || 1, distanciaCm),
    [fraseActual, distanciaCm]
  );

  const metricasRef40 = useMemo(
    () => calcularMetricasDesdeM(fraseActual?.m || 1, 40),
    [fraseActual]
  );

  const guardarCalibracionTarjeta = () => {
    const nuevoPxMm = Number((anchoTarjetaPx / 85.6).toFixed(3));
    setPxPorMmCalibrado(nuevoPxMm);
    setPerfilPantallaId('calibrada_usuario');
    setCalibrandoTarjeta(false);
    try {
      localStorage.setItem(STORAGE_CALIBRACION_PX_MM, String(nuevoPxMm));
    } catch {
      /* silencioso si localStorage no está disponible */
    }
  };

  const manejarCerrar = () => {
    setPantallaPaciente(false);
    setCalibrandoTarjeta(false);
    setEtapa('config');
    if (typeof onCerrar === 'function') onCerrar();
  };

  const seleccionarTamanoM = (tamId) => {
    setInicioId(tamId);
    const idxExacto = frasesDisponibles.findIndex((f) => f.id === tamId);
    const idxDestino = idxExacto >= 0 ? idxExacto : frasesDisponibles.length - 1;
    setIndiceFrase(idxDestino);
    setPalabrasFalladas([]);
    if (etapa === 'leyendo') {
      inicioTiempoRef.current = performance.now();
    }
  };

  const moverEscalon = (delta) => {
    const siguiente = Math.max(0, Math.min(frasesDisponibles.length - 1, indiceSeguro + delta));
    setIndiceFrase(siguiente);
    const destino = frasesDisponibles[siguiente];
    if (destino) setInicioId(destino.id);
    setPalabrasFalladas([]);
    if (etapa === 'leyendo') {
      inicioTiempoRef.current = performance.now();
    }
  };

  const iniciarSecuencia = (ojoForzado) => {
    const idxExacto = frasesDisponibles.findIndex((f) => f.id === inicioId);
    const idx = idxExacto >= 0 ? idxExacto : 0;
    if (ojoForzado) setOjo(ojoForzado);
    setIndiceFrase(idx);
    setCorridasActuales([]);
    setPalabrasFalladas([]);
    setSegundosMedidos(0);
    inicioTiempoRef.current = null;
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

    const alcanzoLimitePantalla =
      !noLeyoNada && mejor && Math.abs(mejor.m - limiteNitido.m) < 0.01;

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
      alcanzoLimitePantalla,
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
    const palabrasStd = calcularPalabrasEstandar(fraseActual.texto);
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
    if (!abierto) return undefined;
    const manejarTecla = (e) => {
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
    window.addEventListener('keydown', manejarTecla);
    return () => window.removeEventListener('keydown', manejarTecla);
  });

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
      /* silencioso si el navegador bloquea portapapeles */
    }
  };

  if (!abierto) return null;

  // Altura x en CSS px: 1M = 1.454 mm; fontSize ~= altura_x * 2.0 (proporción tipográfica serif)
  // Ajustado por distancia (distanciaCm / 40) y calibración física real de pantalla.
  const factorDistancia = Number(distanciaCm) / 40;
  const alturaXMm = (fraseActual?.m || 1) * 1.454 * factorDistancia;
  const tamanoPx = Math.max(9, Number((alturaXMm * pxPorMmActivo * 2.0).toFixed(1)));

  const mostrarPantallaPaciente = abierto && pantallaPaciente;
  const instruccionOjo =
    ojo === 'OD' ? 'tapando el izquierdo' : ojo === 'OI' ? 'tapando el derecho' : 'con ambos ojos';

  if (mostrarPantallaPaciente && (etapa === 'preparado' || etapa === 'leyendo' || etapa === 'errores')) {
    return (
      <div className="fixed inset-0 z-50 bg-white flex flex-col justify-between p-6 sm:p-12">
        <div className="flex flex-wrap justify-between items-center gap-2 text-xs text-slate-500">
          <span className="font-bold">
            {ojo} · {fraseActual.jaeger} ({fraseActual.metrica}) · {metricasActuales.snellen} · LogMAR {metricasActuales.logmar} a {distanciaCm} cm
          </span>
          <div className="flex items-center gap-1.5">
            {['4M', '2.5M', '1.6M', '1M'].map((tam) => (
              <button
                key={tam}
                type="button"
                onClick={() => seleccionarTamanoM(tam)}
                className={`px-2 py-1 rounded-md font-bold border text-[11px] ${
                  fraseActual.id === tam
                    ? 'bg-teal-700 text-white border-teal-700'
                    : 'bg-slate-50 text-slate-700 border-slate-200'
                }`}
              >
                {tam}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setPantallaPaciente(false)}
              className="ml-2 px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 font-bold hover:bg-slate-100"
            >
              Salir de pantalla paciente
            </button>
          </div>
        </div>

        <div className="my-auto max-w-4xl mx-auto text-center px-4">
          {etapa === 'preparado' && (
            <p className="text-sm text-slate-500 font-medium">
              Listo para mostrar {fraseActual.jaeger} ({fraseActual.metrica}) · Pulsa <strong>Empezar</strong> o barra espaciadora
            </p>
          )}
          {etapa === 'leyendo' && (
            <p
              style={{ fontSize: `${tamanoPx}px`, lineHeight: 1.45 }}
              className={`font-serif transition-all duration-150 ${
                contraste === 'bajo' ? 'text-slate-400' : 'text-slate-950'
              }`}
            >
              {fraseActual.texto}
            </p>
          )}
          {etapa === 'errores' && (
            <div className="space-y-4">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                Toca las palabras que falló ({segundosMedidos} s)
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
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Cartilla de lectura"
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
    >
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl overflow-hidden my-auto">
        <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-base sm:text-lg font-black text-slate-900">📖 Cartilla de lectura cercana</h3>
            <p className="text-xs text-slate-500">
              {pacienteNombre ? `Paciente: ${pacienteNombre} · ` : ''}Escala estandarizada Jaeger (J1+–J14), Métrica (0.37M–4.00M), Decimal y LogMAR
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCalibrandoTarjeta((v) => !v)}
              className="px-3 py-1.5 rounded-lg border border-teal-300 bg-teal-50 hover:bg-teal-100 text-teal-900 text-xs font-bold"
            >
              📏 Calibrar pantalla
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

        {calibrandoTarjeta && (
          <div className="px-5 py-3.5 bg-teal-50/70 border-b border-teal-200 space-y-2.5 text-xs">
            <div className="flex flex-wrap justify-between items-center gap-2">
              <p className="font-bold text-teal-950">
                Coloca una tarjeta bancaria o cédula estándar (85.6 mm de ancho) sobre la pantalla y ajusta el recuadro hasta que coincida:
              </p>
              <span className="font-mono font-bold text-teal-900">
                {(anchoTarjetaPx / 85.6).toFixed(2)} px/mm
              </span>
            </div>
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
              <div
                style={{ width: `${anchoTarjetaPx}px`, height: '48px' }}
                className="rounded-lg border-2 border-teal-700 bg-white shadow-xs flex items-center justify-center font-bold text-teal-900 text-[11px] shrink-0"
              >
                Tarjeta 85.6 mm
              </div>
              <div className="flex-1 w-full space-y-2">
                <input
                  type="range"
                  min="220"
                  max="520"
                  value={anchoTarjetaPx}
                  onChange={(e) => setAnchoTarjetaPx(Number(e.target.value))}
                  aria-label="Ancho de tarjeta en píxeles para calibración"
                  className="w-full accent-teal-700"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={guardarCalibracionTarjeta}
                    className="px-3.5 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white font-bold"
                  >
                    Guardar calibración
                  </button>
                  <button
                    type="button"
                    onClick={() => setCalibrandoTarjeta(false)}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 font-bold"
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Barra superior de parámetros siempre visible */}
        <div className="px-5 py-3 bg-slate-50/60 border-b border-slate-200 space-y-2.5 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            <div className="lg:col-span-2">
              <label htmlFor="cartilla-pantalla" className="block text-[11px] font-bold text-slate-600 mb-1">
                Pantalla calibrada
              </label>
              <select
                id="cartilla-pantalla"
                value={perfilPantallaId}
                onChange={(e) => setPerfilPantallaId(e.target.value)}
                className="w-full p-1.5 rounded-lg border border-slate-300 bg-white text-slate-900 font-semibold"
              >
                {PERFILES_PANTALLA.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.id === 'calibrada_usuario'
                      ? `Mi pantalla calibrada (${pxPorMmCalibrado.toFixed(2)} px/mm)`
                      : p.label}
                  </option>
                ))}
              </select>
            </div>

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
                    onClick={() => setOjo(op)}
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
                    onClick={() => setCorreccion(op.id)}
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
          </div>

          {/* Selector de tamaño M activo en todo momento */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-bold text-slate-600">
                {etapa === 'config' ? 'Empezar en:' : 'Tamaño actual:'}
              </span>
              {['4M', '2.5M', '1.6M', '1M'].map((tam) => {
                const activo = etapa === 'config' ? inicioId === tam : fraseActual.id === tam;
                return (
                  <button
                    key={tam}
                    type="button"
                    onClick={() => seleccionarTamanoM(tam)}
                    className={`px-2.5 py-0.5 rounded-md font-bold border text-[11px] transition-colors ${
                      activo
                        ? 'bg-teal-700 text-white border-teal-700'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {tam}
                  </button>
                );
              })}

              {(etapa === 'preparado' || etapa === 'leyendo') && (
                <div className="inline-flex items-center gap-1 ml-1">
                  <button
                    type="button"
                    onClick={() => moverEscalon(-1)}
                    disabled={indiceSeguro === 0}
                    className="px-2 py-0.5 rounded-md border border-slate-300 bg-white text-slate-700 font-bold text-[11px] disabled:opacity-40"
                    title="Subir tamaño de letra"
                  >
                    + Grande
                  </button>
                  <button
                    type="button"
                    onClick={() => moverEscalon(1)}
                    disabled={indiceSeguro >= frasesDisponibles.length - 1}
                    className="px-2 py-0.5 rounded-md border border-slate-300 bg-white text-slate-700 font-bold text-[11px] disabled:opacity-40"
                    title="Bajar tamaño de letra"
                  >
                    − Chica
                  </button>
                </div>
              )}
            </div>

            <span className="text-[11px] text-slate-500">
              Límite nítido: <strong>{limiteNitido.jaeger} ({limiteNitido.metrica})</strong> ·{' '}
              <strong>{limiteNitido.snellen}</strong> · Dec <strong>{limiteNitido.decimal}</strong> · LogMAR{' '}
              <strong>{limiteNitido.logmar}</strong>
            </span>
          </div>
        </div>

        <div className="p-5 space-y-4">
          {etapa === 'config' && (
            <div className="space-y-4">
              <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 text-xs text-blue-900">
                Esta pantalla dibuja nítido hasta <strong>{limiteNitido.metrica} ({limiteNitido.jaeger} · {limiteNitido.snellen} a {distanciaCm} cm)</strong>. Selección activa: <strong>{fraseActual.jaeger} ({fraseActual.metrica})</strong> ({tamanoPx} px).
              </div>

              {/* Vista previa en vivo del tamaño seleccionado */}
              <div className="p-5 rounded-2xl border border-dashed border-slate-300 bg-slate-50/60 text-center">
                <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                  Vista previa de tamaño ({fraseActual.jaeger} · {fraseActual.metrica} · {metricasActuales.snellen} a {distanciaCm} cm)
                </span>
                <p
                  style={{ fontSize: `${tamanoPx}px`, lineHeight: 1.45 }}
                  className={`font-serif transition-all duration-150 ${
                    contraste === 'bajo' ? 'text-slate-400' : 'text-slate-900'
                  }`}
                >
                  {fraseActual.texto}
                </p>
              </div>

              <div className="flex flex-wrap justify-between items-center gap-2 pt-2">
                <span className="text-[11px] text-slate-500">
                  Con teclado: barra espaciadora para empezar, terminar y seguir.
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
                  {fraseActual.jaeger} ({fraseActual.metrica}) · Ref 40 cm: {metricasRef40.decimal} · LogMAR {metricasActuales.logmar}
                </span>
                <span className="font-semibold text-slate-600">
                  {metricasActuales.snellen} (Dec {metricasActuales.decimal}) a {distanciaCm} cm · frase {indiceSeguro + 1} de {frasesDisponibles.length}
                </span>
              </div>

              <div className="p-6 rounded-2xl border border-slate-200 bg-slate-50 min-h-[160px] flex items-center justify-center text-center">
                {etapa === 'preparado' ? (
                  <p className="text-xs sm:text-sm text-slate-600 max-w-lg leading-relaxed">
                    La frase (<strong>{fraseActual.jaeger} · {fraseActual.metrica}</strong>) está lista al tocar <strong>«Empezar»</strong>. Pídele al paciente que la lea en voz alta, a{' '}
                    <strong>{distanciaCm} cm</strong>,{' '}
                    <strong>{correccion === 'con_lente' ? 'con su lente' : 'sin lente'}</strong>,{' '}
                    <strong>{instruccionOjo}</strong>.
                  </p>
                ) : (
                  <p
                    style={{ fontSize: `${tamanoPx}px`, lineHeight: 1.45 }}
                    className={`font-serif transition-all duration-150 ${
                      contraste === 'bajo' ? 'text-slate-400' : 'text-slate-950'
                    }`}
                  >
                    {fraseActual.texto}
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
                  <span className="hidden sm:inline text-[11px] text-slate-400">
                    Con teclado: barra espaciadora
                  </span>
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
                  Toca las palabras que falló ({segundosMedidos} s)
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
                        {resumenActual.alcanzoLimitePantalla ? ' o mejor' : ''}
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
                  <span className="text-amber-900 font-semibold block">Aumento sugerido</span>
                  <strong className="text-lg font-black text-amber-950">
                    {resumenActual.aumentoSugerido || 'No requiere'}
                  </strong>
                  <span className="block text-[10px] text-amber-800">
                    Punto de partida hacia 1.00M (J5)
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
  );
}