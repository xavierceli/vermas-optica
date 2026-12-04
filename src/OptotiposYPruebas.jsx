import { useState, useEffect, useCallback } from 'react';
import { safeNum } from './utilidades';
import { mostrarAviso } from './avisos';
import { IconoImprimir } from './componentes/Iconos.jsx';
import {
  guardarResultadoPruebaDigital,
  listarPruebasDigitalesGuardadas,
} from './servicios/serviciosBloque2';

const CLAVE_CALIBRACION = 'vermas_calibracion_optotipos_v1';

const AGUDEZAS_SNELLEN = [
  { label: '20/200', factor: 10 },
  { label: '20/100', factor: 5 },
  { label: '20/70', factor: 3.5 },
  { label: '20/50', factor: 2.5 },
  { label: '20/40', factor: 2 },
  { label: '20/30', factor: 1.5 },
  { label: '20/25', factor: 1.25 },
  { label: '20/20', factor: 1 },
  { label: '20/15', factor: 0.75 },
];

const FILAS_OPTOTIPOS = [
  ['E', 'F', 'P', 'T', 'O'],
  ['T', 'O', 'Z', 'L', 'P'],
  ['L', 'P', 'E', 'D', 'F'],
  ['P', 'E', 'C', 'F', 'D'],
  ['E', 'D', 'F', 'C', 'Z'],
];

const DIRECCIONES_E = [0, 90, 180, 270];

const LAMINAS_COLOR = [
  { id: 1, numero: '12', fondo: '#64748b', colorTexto: '#f97316', descripcion: 'Lámina de control' },
  { id: 2, numero: '8', fondo: '#65a30d', colorTexto: '#dc2626', descripcion: 'Eje rojo-verde' },
  { id: 3, numero: '29', fondo: '#dc2626', colorTexto: '#4d7c0f', descripcion: 'Eje rojo-verde' },
  { id: 4, numero: '5', fondo: '#16a34a', colorTexto: '#ea580c', descripcion: 'Eje deuteranopía' },
  { id: 5, numero: '74', fondo: '#b45309', colorTexto: '#15803d', descripcion: 'Eje protanopía' },
  { id: 6, numero: '45', fondo: '#4d7c0f', colorTexto: '#e11d48', descripcion: 'Discriminación fina' },
];

const PREGUNTAS_OSDI = [
  '¿Ha sentido sensibilidad a la luz durante la última semana?',
  '¿Ha tenido sensación de arenilla o cuerpo extraño en los ojos?',
  '¿Ha sentido dolor o ardor ocular?',
  '¿Ha tenido visión borrosa intermitente?',
  '¿Ha sentido mala calidad visual al leer o trabajar?',
  '¿Le cuesta leer por molestias oculares?',
  '¿Tiene dificultad para conducir de noche?',
  '¿Le molestan los ojos al trabajar frente a computadora o celular?',
  '¿Le incomoda mirar televisión por períodos prolongados?',
  '¿Le arden los ojos en ambientes con viento, aire acondicionado o baja humedad?',
];

export default function OptotiposYPruebas() {
  const [seccion, setSeccion] = useState('optotipos');
  const [pacienteNombre, setPacienteNombre] = useState('');
  const [ojoActivo, setOjoActivo] = useState('OD');
  const [historialPruebas, setHistorialPruebas] = useState([]);

  // Calibracion
  const [pxTarjeta, setPxTarjeta] = useState(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem(CLAVE_CALIBRACION) || '{}');
      return safeNum(saved.pxTarjeta) || 320;
    } catch {
      return 320;
    }
  });
  const [distanciaMetros, setDistanciaMetros] = useState(4);
  const [modoEspejo, setModoEspejo] = useState(false);

  // Proyector Optotipos
  const [cartilla, setCartilla] = useState('snellen');
  const [idxAgudeza, setIdxAgudeza] = useState(3);
  const [idxFila, setIdxFila] = useState(0);
  const [pantallaNegra, setPantallaNegra] = useState(false);

  // Cartilla de lectura cronometrada
  const [lecturaActiva, setLecturaActiva] = useState(false);
  const [segundosLectura, setSegundosLectura] = useState(0);
  const [erroresLectura, setErroresLectura] = useState(0);
  const [tamanoLectura, setTamanoLectura] = useState('1.0M (20/50)');

  // Sensibilidad al contraste
  const [nivelContraste, setNivelContraste] = useState(0);
  const nivelesOpacidad = [1, 0.7, 0.45, 0.28, 0.16, 0.09, 0.05, 0.025];
  const nivelesLogCS = ['0.45', '0.75', '1.05', '1.35', '1.50', '1.65', '1.80', '1.95'];

  // Vision de color
  const [idxLamina, setIdxLamina] = useState(0);
  const [aciertosColor, setAciertosColor] = useState(0);
  const [respuestaColor, setRespuestaColor] = useState('');

  // OSDI Ojo seco
  const [respuestasOsdi, setRespuestasOsdi] = useState(() => Array(10).fill(0));

  useEffect(() => {
    let activo = true;
    listarPruebasDigitalesGuardadas(25)
      .then((lista) => {
        if (activo) setHistorialPruebas(lista);
      })
      .catch(() => {});
    return () => {
      activo = false;
    };
  }, []);

  useEffect(() => {
    if (!lecturaActiva) return undefined;
    const timer = setInterval(() => {
      setSegundosLectura((s) => s + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [lecturaActiva]);

  const cambiarAgudeza = useCallback((delta) => {
    setIdxAgudeza((prev) => Math.max(0, Math.min(AGUDEZAS_SNELLEN.length - 1, prev + delta)));
  }, []);

  useEffect(() => {
    if (seccion !== 'optotipos') return undefined;
    const manejarTecla = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        cambiarAgudeza(-1);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        cambiarAgudeza(1);
      } else if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault();
        setIdxFila((f) => (f + 1) % FILAS_OPTOTIPOS.length);
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        setIdxFila((f) => (f - 1 + FILAS_OPTOTIPOS.length) % FILAS_OPTOTIPOS.length);
      } else if (e.key.toLowerCase() === 'b') {
        setPantallaNegra((n) => !n);
      }
    };
    window.addEventListener('keydown', manejarTecla);
    return () => window.removeEventListener('keydown', manejarTecla);
  }, [seccion, cambiarAgudeza]);

  const guardarCalibracion = () => {
    try {
      window.localStorage.setItem(
        CLAVE_CALIBRACION,
        JSON.stringify({ pxTarjeta, distanciaMetros, modoEspejo })
      );
      mostrarAviso('Calibración de pantalla guardada en este equipo.', 'success');
    } catch {
      // Silencioso
    }
  };

  const registrarPrueba = async (tipoPrueba, resultadoResumen, detalleJson = {}) => {
    const registro = {
      paciente_nombre: pacienteNombre.trim() || 'Paciente en consulta',
      tipo_prueba: tipoPrueba,
      ojo: ojoActivo,
      resultado_resumen: resultadoResumen,
      detalle_json: detalleJson,
    };
    setHistorialPruebas((prev) => [{ id: `tmp-${Date.now()}`, ...registro }, ...prev]);
    try {
      await guardarResultadoPruebaDigital(registro);
      mostrarAviso(`Resultado de "${tipoPrueba}" guardado en Supabase.`, 'success');
    } catch {
      mostrarAviso(`Resultado de "${tipoPrueba}" guardado localmente.`, 'info');
    }
  };

  // Cálculo físico calibrado: una tarjeta bancaria mide 85.6 mm
  const pxPorMm = pxTarjeta / 85.6;
  const altura2020Mm = distanciaMetros * 1.454;
  const agudezaActual = AGUDEZAS_SNELLEN[idxAgudeza];
  const tamanoLetraPx = Math.max(12, Math.round(altura2020Mm * agudezaActual.factor * pxPorMm));

  const puntajeOsdi = Math.round(
    (respuestasOsdi.reduce((acc, val) => acc + val, 0) * 25) / respuestasOsdi.length
  );
  const clasificacionOsdi =
    puntajeOsdi <= 12
      ? 'Superficie ocular normal'
      : puntajeOsdi <= 22
      ? 'Ojo seco leve'
      : puntajeOsdi <= 32
      ? 'Ojo seco moderado'
      : 'Ojo seco severo';

  return (
    <div className="space-y-5">
      {/* Cabecera */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3">
          <div>
            <h2 className="text-xl sm:text-2xl font-black text-slate-900">Optotipos y Pruebas Visuales Digitales</h2>
            <p className="text-xs sm:text-sm text-slate-500 font-medium mt-0.5">
              Proyector calibrado con soporte para presentador inalámbrico y pruebas clínicas con reporte.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              aria-label="Nombre del paciente para pruebas"
              value={pacienteNombre}
              onChange={(e) => setPacienteNombre(e.target.value)}
              placeholder="Nombre del paciente (opcional)…"
              className="px-3 py-1.5 rounded-xl border border-slate-300 bg-slate-50 text-xs font-medium text-slate-900"
            />
            <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200">
              {['OD', 'OI', 'AO'].map((ojo) => (
                <button
                  key={ojo}
                  type="button"
                  onClick={() => setOjoActivo(ojo)}
                  className={`px-3 py-1 rounded-lg text-xs font-black ${
                    ojoActivo === ojo ? 'bg-slate-900 text-white' : 'text-slate-600'
                  }`}
                >
                  {ojo}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Navegacion de pruebas */}
        <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
          {[
            { id: 'optotipos', label: 'Proyector Optotipos' },
            { id: 'calibracion', label: 'Calibrar pantalla' },
            { id: 'lectura', label: 'Cartilla lectura' },
            { id: 'contraste', label: 'Sensibilidad contraste' },
            { id: 'color', label: 'Visión de color' },
            { id: 'osdi', label: 'Ojo seco (OSDI)' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSeccion(tab.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition ${
                seccion === tab.id
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* 1. PROYECTOR DE OPTOTIPOS */}
      {seccion === 'optotipos' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div className="flex flex-wrap justify-between items-center gap-3">
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: 'snellen', label: 'Snellen' },
                { id: 'direccional', label: 'E Direccional' },
                { id: 'numeros', label: 'Números' },
                { id: 'duocromo', label: 'Duocromo R/V' },
                { id: 'reloj', label: 'Reloj Astigmático' },
              ].map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCartilla(c.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border ${
                    cartilla === c.id ? 'bg-teal-700 text-white border-teal-700' : 'bg-slate-50 text-slate-700 border-slate-200'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => cambiarAgudeza(-1)} className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-black">
                Más grande (↑)
              </button>
              <span className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-black tabular-nums">
                {agudezaActual.label} • {distanciaMetros}m
              </span>
              <button type="button" onClick={() => cambiarAgudeza(1)} className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-black">
                Más pequeño (↓)
              </button>
              <button
                type="button"
                onClick={() => setIdxFila((f) => (f + 1) % FILAS_OPTOTIPOS.length)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-bold"
              >
                Cambiar letras (→)
              </button>
              <button
                type="button"
                onClick={() => setPantallaNegra((n) => !n)}
                className="px-3 py-1.5 rounded-lg bg-slate-100 text-xs font-bold"
              >
                {pantallaNegra ? 'Encender' : 'Reposo (B)'}
              </button>
              <button
                type="button"
                onClick={() =>
                  registrarPrueba('Agudeza Visual', `${ojoActivo}: ${agudezaActual.label} a ${distanciaMetros}m`, {
                    cartilla,
                    agudeza: agudezaActual.label,
                    distanciaMetros,
                  })
                }
                className="px-3.5 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-bold"
              >
                Guardar AV {agudezaActual.label}
              </button>
            </div>
          </div>

          <div
            className={`min-h-[340px] rounded-2xl border border-slate-300 flex items-center justify-center p-8 select-none transition ${
              pantallaNegra ? 'bg-slate-950 text-slate-950' : 'bg-white text-slate-950'
            }`}
            style={{ transform: modoEspejo ? 'scaleX(-1)' : 'none' }}
          >
            {!pantallaNegra && cartilla === 'snellen' && (
              <div className="flex items-center justify-center gap-8 font-black tracking-widest" style={{ fontSize: `${tamanoLetraPx}px`, lineHeight: 1.1 }}>
                {FILAS_OPTOTIPOS[idxFila].map((letra, i) => (
                  <span key={`${letra}-${i}`}>{letra}</span>
                ))}
              </div>
            )}

            {!pantallaNegra && cartilla === 'numeros' && (
              <div className="flex items-center justify-center gap-8 font-black tracking-widest tabular-nums" style={{ fontSize: `${tamanoLetraPx}px`, lineHeight: 1.1 }}>
                {['8', '5', '2', '9', '3'].slice(0, 5).map((num, i) => (
                  <span key={`${num}-${i}`}>{(Number(num) + idxFila) % 10}</span>
                ))}
              </div>
            )}

            {!pantallaNegra && cartilla === 'direccional' && (
              <div className="flex items-center justify-center gap-8 font-black" style={{ fontSize: `${tamanoLetraPx}px`, lineHeight: 1.1 }}>
                {DIRECCIONES_E.map((deg) => (
                  <span key={deg} style={{ display: 'inline-block', transform: `rotate(${(deg + idxFila * 90) % 360}deg)` }}>
                    E
                  </span>
                ))}
              </div>
            )}

            {!pantallaNegra && cartilla === 'duocromo' && (
              <div className="grid grid-cols-2 w-full max-w-2xl rounded-2xl overflow-hidden border border-slate-400 font-black text-center">
                <div className="bg-red-600 text-slate-950 py-14 px-6" style={{ fontSize: `${Math.min(72, tamanoLetraPx)}px` }}>
                  E F P
                </div>
                <div className="bg-emerald-600 text-slate-950 py-14 px-6" style={{ fontSize: `${Math.min(72, tamanoLetraPx)}px` }}>
                  T O Z
                </div>
              </div>
            )}

            {!pantallaNegra && cartilla === 'reloj' && (
              <svg viewBox="0 0 240 240" className="w-72 h-72">
                <circle cx="120" cy="120" r="105" fill="none" stroke="#0f172a" strokeWidth="2" />
                {Array.from({ length: 12 }).map((_, idx) => {
                  const ang = (idx * 30 * Math.PI) / 180;
                  const x1 = 120 + Math.cos(ang) * 22;
                  const y1 = 120 + Math.sin(ang) * 22;
                  const x2 = 120 + Math.cos(ang) * 95;
                  const y2 = 120 + Math.sin(ang) * 95;
                  return <line key={idx} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#0f172a" strokeWidth="3" />;
                })}
              </svg>
            )}
          </div>
        </div>
      )}

      {/* 2. CALIBRACION */}
      {seccion === 'calibracion' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5 max-w-2xl">
          <h3 className="font-black text-slate-900 text-base">Calibración física con tarjeta bancaria (85.6 mm)</h3>
          <p className="text-xs text-slate-600">
            Coloca una tarjeta bancaria o cédula sobre la pantalla y ajusta el control hasta que el rectángulo azul mida exactamente el ancho de la tarjeta.
          </p>
          <div className="py-4">
            <div
              className="h-28 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-bold text-xs shadow-md"
              style={{ width: `${pxTarjeta}px` }}
            >
              Ancho tarjeta: {pxTarjeta} px
            </div>
          </div>
          <input
            type="range"
            min="180"
            max="520"
            value={pxTarjeta}
            onChange={(e) => setPxTarjeta(Number(e.target.value))}
            className="w-full"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Distancia del gabinete (metros)</label>
              <select
                value={distanciaMetros}
                onChange={(e) => setDistanciaMetros(Number(e.target.value))}
                className="w-full p-2.5 border border-slate-300 rounded-xl text-sm font-bold"
              >
                <option value={2}>2 metros</option>
                <option value={3}>3 metros</option>
                <option value={4}>4 metros</option>
                <option value={5}>5 metros</option>
                <option value={6}>6 metros</option>
              </select>
            </div>
            <div className="flex items-end">
              <label className="flex items-center gap-2.5 p-2.5 rounded-xl border border-slate-200 bg-slate-50 w-full cursor-pointer">
                <input type="checkbox" checked={modoEspejo} onChange={(e) => setModoEspejo(e.target.checked)} className="h-4 w-4" />
                <span className="text-xs font-bold text-slate-800">Modo espejo (gabinete con espejo)</span>
              </label>
            </div>
          </div>
          <button type="button" onClick={guardarCalibracion} className="px-5 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold">
            Guardar calibración
          </button>
        </div>
      )}

      {/* 3. CARTILLA DE LECTURA CRONOMETRADA */}
      {seccion === 'lectura' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <div className="flex flex-wrap justify-between items-center gap-3">
            <div>
              <h3 className="font-black text-slate-900 text-base">Cartilla de lectura cercana cronometrada (40 cm)</h3>
              <p className="text-xs text-slate-500">Mide velocidad en palabras por minuto (ppm) y agudeza funcional de cerca.</p>
            </div>
            <div className="flex items-center gap-2">
              <select value={tamanoLectura} onChange={(e) => setTamanoLectura(e.target.value)} className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-bold">
                <option value="2.0M (20/100)">2.0M (20/100)</option>
                <option value="1.25M (20/63)">1.25M (20/63)</option>
                <option value="1.0M (20/50)">1.0M (20/50)</option>
                <option value="0.8M (20/40)">0.8M (20/40)</option>
              </select>
              <button
                type="button"
                onClick={() => {
                  if (!lecturaActiva) {
                    setSegundosLectura(0);
                    setErroresLectura(0);
                  }
                  setLecturaActiva((a) => !a);
                }}
                className="px-4 py-1.5 rounded-xl bg-teal-700 text-white text-xs font-bold"
              >
                {lecturaActiva ? 'Detener cronómetro' : 'Iniciar lectura'}
              </button>
            </div>
          </div>

          <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 text-slate-900 font-medium leading-relaxed text-base">
            La visión clara y cómoda permite realizar tareas cotidianas como leer un libro, revisar mensajes en el teléfono o conducir con seguridad tanto de día como de noche.
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-4 text-xs tabular-nums">
              <span>Tiempo: <strong>{segundosLectura}s</strong></span>
              <span>Errores: <strong>{erroresLectura}</strong></span>
              <button type="button" onClick={() => setErroresLectura((e) => e + 1)} className="px-2.5 py-1 rounded-lg border border-rose-300 text-rose-700 font-bold">
                + Marcar error
              </button>
              <span>
                Velocidad:{' '}
                <strong>
                  {segundosLectura > 0 ? Math.max(0, Math.round(((28 - erroresLectura) / segundosLectura) * 60)) : 0} ppm
                </strong>
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                const ppm = segundosLectura > 0 ? Math.max(0, Math.round(((28 - erroresLectura) / segundosLectura) * 60)) : 0;
                registrarPrueba('Cartilla de Lectura', `${ojoActivo}: ${tamanoLectura} • ${ppm} ppm (${erroresLectura} errores)`, {
                  tamanoLectura,
                  segundosLectura,
                  erroresLectura,
                  ppm,
                });
              }}
              className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold"
            >
              Guardar resultado de lectura
            </button>
          </div>
        </div>
      )}

      {/* 4. SENSIBILIDAD AL CONTRASTE */}
      {seccion === 'contraste' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
          <div className="flex justify-between items-center">
            <div>
              <h3 className="font-black text-slate-900 text-base">Sensibilidad al Contraste (estilo Pelli-Robson)</h3>
              <p className="text-xs text-slate-500">Nivel {nivelContraste + 1} de {nivelesOpacidad.length} • Puntaje estimado: {nivelesLogCS[nivelContraste]} log CS</p>
            </div>
            <button type="button" onClick={() => setNivelContraste(0)} className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-bold">
              Reiniciar
            </button>
          </div>

          <div className="h-48 rounded-2xl border border-slate-200 bg-white flex items-center justify-center">
            <span
              className="text-7xl font-black tracking-widest select-none"
              style={{ color: `rgba(15, 23, 42, ${nivelesOpacidad[nivelContraste]})` }}
            >
              H K S
            </span>
          </div>

          <div className="flex flex-wrap justify-between items-center gap-3">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setNivelContraste((n) => Math.min(nivelesOpacidad.length - 1, n + 1))}
                className="px-4 py-2 rounded-xl bg-emerald-700 text-white text-xs font-bold"
              >
                ✓ Las lee bien (siguiente nivel)
              </button>
              <button
                type="button"
                onClick={() =>
                  registrarPrueba(
                    'Sensibilidad al Contraste',
                    `${ojoActivo}: ${nivelesLogCS[nivelContraste]} log CS (${nivelContraste >= 5 ? 'Normal' : 'Contraste reducido'})`,
                    { nivel: nivelContraste + 1, logCS: nivelesLogCS[nivelContraste] }
                  )
                }
                className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold"
              >
                No las ve / Guardar reporte ({nivelesLogCS[nivelContraste]} log CS)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 5. VISION DE COLOR ISHIHARA */}
      {seccion === 'color' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
          <div className="flex justify-between items-center">
            <div>
              <h3 className="font-black text-slate-900 text-base">Tamizaje de Visión de Color (Láminas Ishihara)</h3>
              <p className="text-xs text-slate-500">Lámina {idxLamina + 1} de {LAMINAS_COLOR.length} • Aciertos acumulados: {aciertosColor}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setIdxLamina(0);
                setAciertosColor(0);
                setRespuestaColor('');
              }}
              className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-bold"
            >
              Reiniciar test
            </button>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-6">
            <div
              className="w-48 h-48 rounded-full flex items-center justify-center font-black text-5xl select-none shadow-inner border-4 border-slate-200"
              style={{
                backgroundColor: LAMINAS_COLOR[idxLamina].fondo,
                color: LAMINAS_COLOR[idxLamina].colorTexto,
              }}
            >
              {LAMINAS_COLOR[idxLamina].numero}
            </div>
            <div className="space-y-3 flex-1">
              <p className="text-xs font-bold text-slate-600">{LAMINAS_COLOR[idxLamina].descripcion}</p>
              <input
                type="text"
                value={respuestaColor}
                onChange={(e) => setRespuestaColor(e.target.value)}
                placeholder="¿Qué número ve el paciente?"
                className="w-full max-w-xs p-2.5 border border-slate-300 rounded-xl text-sm font-bold"
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const correcto = respuestaColor.trim() === LAMINAS_COLOR[idxLamina].numero;
                    const nuevosAciertos = aciertosColor + (correcto ? 1 : 0);
                    setAciertosColor(nuevosAciertos);
                    setRespuestaColor('');
                    if (idxLamina + 1 < LAMINAS_COLOR.length) {
                      setIdxLamina((i) => i + 1);
                    } else {
                      registrarPrueba(
                        'Visión de Color',
                        `${ojoActivo}: ${nuevosAciertos}/${LAMINAS_COLOR.length} láminas (${nuevosAciertos >= 5 ? 'Normal' : 'Posible deficiencia rojo-verde'})`,
                        { aciertos: nuevosAciertos, total: LAMINAS_COLOR.length }
                      );
                    }
                  }}
                  className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold"
                >
                  {idxLamina + 1 < LAMINAS_COLOR.length ? 'Siguiente lámina' : 'Finalizar y guardar reporte'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 6. OJO SECO OSDI */}
      {seccion === 'osdi' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <div className="flex flex-wrap justify-between items-center gap-3">
            <div>
              <h3 className="font-black text-slate-900 text-base">Cuestionario Digital de Ojo Seco (OSDI)</h3>
              <p className="text-xs text-slate-500">Evalúa frecuencia de síntomas de 0 (Nunca) a 4 (Siempre).</p>
            </div>
            <div className="px-3.5 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs font-black text-amber-900 tabular-nums">
              Puntaje: {puntajeOsdi} / 100 • {clasificacionOsdi}
            </div>
          </div>

          <div className="space-y-2.5">
            {PREGUNTAS_OSDI.map((preg, idx) => (
              <div key={preg} className="p-3 rounded-xl border border-slate-200 bg-slate-50/50 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                <span className="text-xs font-semibold text-slate-800">{idx + 1}. {preg}</span>
                <div className="flex gap-1">
                  {[
                    { v: 0, t: 'Nunca' },
                    { v: 1, t: 'A veces' },
                    { v: 2, t: 'Mitad' },
                    { v: 3, t: 'Casi siempre' },
                    { v: 4, t: 'Siempre' },
                  ].map((op) => (
                    <button
                      key={op.v}
                      type="button"
                      onClick={() =>
                        setRespuestasOsdi((prev) => prev.map((val, i) => (i === idx ? op.v : val)))
                      }
                      className={`px-2 py-1 rounded-lg text-[10px] font-bold border ${
                        respuestasOsdi[idx] === op.v
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-white text-slate-600 border-slate-200'
                      }`}
                    >
                      {op.t}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() =>
                registrarPrueba('Cuestionario OSDI Ojo Seco', `${puntajeOsdi}/100 (${clasificacionOsdi})`, {
                  puntajeOsdi,
                  clasificacionOsdi,
                  respuestasOsdi,
                })
              }
              className="px-5 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold"
            >
              Guardar reporte OSDI
            </button>
          </div>
        </div>
      )}

      {/* Historial de pruebas guardadas */}
      {historialPruebas.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
          <div className="flex justify-between items-center">
            <h3 className="font-black text-slate-900 text-sm">Reportes recientes de pruebas digitales</h3>
            <button type="button" onClick={() => window.print()} className="px-3 py-1.5 rounded-lg bg-slate-100 text-xs font-bold inline-flex items-center gap-1">
              <IconoImprimir className="w-3.5 h-3.5" />
              <span>Imprimir pantalla</span>
            </button>
          </div>
          <div className="divide-y divide-slate-100 text-xs">
            {historialPruebas.slice(0, 8).map((h, i) => (
              <div key={h.id || i} className="py-2 flex justify-between items-center">
                <div>
                  <strong className="text-slate-900">{h.tipo_prueba}</strong>
                  <span className="text-slate-500 ml-2">({h.paciente_nombre} • {h.ojo})</span>
                </div>
                <span className="font-bold text-teal-800">{h.resultado_resumen}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}