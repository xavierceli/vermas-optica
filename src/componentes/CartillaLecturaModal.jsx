import { useMemo, useRef, useState } from 'react';
import { safeString } from '../utilidades.js';

const FRASES_LECTURA = [
  {
    id: '4M',
    m: 4.0,
    texto: 'El sol brilla con fuerza sobre las montañas verdes de nuestra ciudad.',
  },
  {
    id: '3.2M',
    m: 3.2,
    texto: 'Los niños juegan tranquilos en el parque mientras sus padres conversan.',
  },
  {
    id: '2.5M',
    m: 2.5,
    texto: 'Mi primo aprendió a nadar este verano en la playa grande junto al mar.',
  },
  {
    id: '2M',
    m: 2.0,
    texto: 'Cada mañana preparamos café caliente antes de abrir las puertas del local.',
  },
  {
    id: '1.6M',
    m: 1.6,
    texto: 'La lectura diaria mejora la memoria y ayuda a mantener la mente siempre activa.',
  },
  {
    id: '1.25M',
    m: 1.25,
    texto: 'Es importante revisar la visión cada año para cuidar la salud de nuestros ojos.',
  },
  {
    id: '1M',
    m: 1.0,
    texto: 'Un buen descanso nocturno permite trabajar con claridad y sin fatiga visual.',
  },
];

const calcularSnellenYLogmar = (m, distanciaCm) => {
  const distMetros = Number(distanciaCm) / 100;
  if (!distMetros || !m) return { snellen: '20/20', logmar: '0.00', denom: 20 };
  const mar = m / distMetros;
  const denom = Math.max(10, Math.round(20 * mar));
  const logmar = Math.log10(denom / 20);
  return {
    snellen: `20/${denom}`,
    logmar: (Math.abs(logmar) < 0.005 ? 0 : logmar).toFixed(2),
    denom,
  };
};

export default function CartillaLecturaModal({
  abierto,
  onCerrar,
  onPasarAlExamen,
  pacienteNombre = '',
}) {
  const [distanciaCm, setDistanciaCm] = useState(40);
  const [ojo, setOjo] = useState('OD');
  const [correccion, setCorreccion] = useState('sin_lente');
  const [contraste, setContraste] = useState('normal');
  const [inicioId, setInicioId] = useState('4M');

  const [etapa, setEtapa] = useState('config'); // 'config' | 'leyendo' | 'errores' | 'resultado'
  const [pantallaPaciente, setPantallaPaciente] = useState(false);
  const [indiceFrase, setIndiceFrase] = useState(0);
  const [leyendoActivo, setLeyendoActivo] = useState(false);
  const [palabrasFalladas, setPalabrasFalladas] = useState([]);
  const [corridasActuales, setCorridasActuales] = useState([]);
  const [historialSesion, setHistorialSesion] = useState([]);
  const [copiadoOk, setCopiadoOk] = useState(false);

  const inicioTiempoRef = useRef(null);

  const manejarCerrar = () => {
    setPantallaPaciente(false);
    setLeyendoActivo(false);
    if (typeof onCerrar === 'function') onCerrar();
  };

  const fraseActual = FRASES_LECTURA[indiceFrase] || FRASES_LECTURA[0];
  const palabrasFrase = useMemo(
    () => safeString(fraseActual?.texto).split(/\s+/).filter(Boolean),
    [fraseActual]
  );

  const agudezaFrase = useMemo(
    () => calcularSnellenYLogmar(fraseActual?.m || 1, distanciaCm),
    [fraseActual, distanciaCm]
  );

  const iniciarPrueba = (ojoForzado) => {
    const idx = Math.max(
      0,
      FRASES_LECTURA.findIndex((f) => f.id === inicioId)
    );
    if (ojoForzado) setOjo(ojoForzado);
    setIndiceFrase(idx);
    setCorridasActuales([]);
    setPalabrasFalladas([]);
    setLeyendoActivo(false);
    inicioTiempoRef.current = null;
    setEtapa('leyendo');
  };

  const comenzarCronometro = () => {
    inicioTiempoRef.current = performance.now();
    setLeyendoActivo(true);
  };

  const terminarLecturaFrase = () => {
    const ahora = performance.now();
    const inicio = inicioTiempoRef.current || ahora;
    const segundos = Math.max(0.4, (ahora - inicio) / 1000);
    setLeyendoActivo(false);
    setPalabrasFalladas([]);
    setCorridasActuales((prev) => [
      ...prev.filter((c) => c.id !== fraseActual.id),
      {
        id: fraseActual.id,
        m: fraseActual.m,
        segundos,
        totalPalabras: palabrasFrase.length,
        errores: 0,
        ppm: 0,
        legible: true,
        ...calcularSnellenYLogmar(fraseActual.m, distanciaCm),
      },
    ]);
    setEtapa('errores');
  };

  const marcarNoPuedeLeer = () => {
    setLeyendoActivo(false);
    const registroNoLegible = {
      id: fraseActual.id,
      m: fraseActual.m,
      segundos: 0,
      totalPalabras: palabrasFrase.length,
      errores: palabrasFrase.length,
      ppm: 0,
      legible: false,
      ...calcularSnellenYLogmar(fraseActual.m, distanciaCm),
    };
    const listaFinal = [...corridasActuales.filter((c) => c.id !== fraseActual.id), registroNoLegible];
    setCorridasActuales(listaFinal);
    finalizarCorrida(listaFinal);
  };

  const togglePalabraError = (idx) => {
    setPalabrasFalladas((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
    );
  };

  const confirmarErroresYSeguir = (forzarFin = false) => {
    const erroresCount = palabrasFalladas.length;
    const actualizada = corridasActuales.map((c) => {
      if (c.id !== fraseActual.id) return c;
      const palabrasValidas = Math.max(0, c.totalPalabras - erroresCount);
      const ppm = c.segundos > 0 ? (palabrasValidas / c.segundos) * 60 : 0;
      return {
        ...c,
        errores: erroresCount,
        ppm: Number(ppm.toFixed(1)),
        legible: palabrasValidas > 0,
      };
    });
    setCorridasActuales(actualizada);

    const siguienteIdx = indiceFrase + 1;
    if (forzarFin || siguienteIdx >= FRASES_LECTURA.length) {
      finalizarCorrida(actualizada);
      return;
    }

    setIndiceFrase(siguienteIdx);
    setPalabrasFalladas([]);
    setLeyendoActivo(false);
    inicioTiempoRef.current = null;
    setEtapa('leyendo');
  };

  const finalizarCorrida = (listaCorridas) => {
    const legibles = listaCorridas.filter((c) => c.legible && c.ppm > 0);
    const mejor = legibles.length > 0 ? legibles[legibles.length - 1] : listaCorridas[0];
    const velMax = legibles.reduce((max, c) => Math.max(max, c.ppm), 0);
    const critica =
      legibles.find((c, i) => {
        const sig = legibles[i + 1];
        return sig && sig.ppm < c.ppm * 0.75;
      }) || mejor;

    const resumen = {
      id: `${Date.now()}_${ojo}_${correccion}`,
      ojo,
      correccion,
      distanciaCm,
      contraste,
      avSnellen: mejor?.snellen || '20/200',
      avLogmar: mejor?.logmar || '1.00',
      velocidadMax: velMax.toFixed(1),
      letraCritica: critica?.id || '—',
      detalles: listaCorridas,
    };

    setHistorialSesion((prev) => [
      resumen,
      ...prev.filter((h) => !(h.ojo === ojo && h.correccion === correccion)),
    ]);
    setPantallaPaciente(false);
    setEtapa('resultado');
  };

  const resumenActual = historialSesion[0] || null;

  const textoCopia = useMemo(() => {
    if (!resumenActual) return '';
    const etiquetaCorr = resumenActual.correccion === 'con_lente' ? 'con lente' : 'sin lente';
    return `Cartilla de lectura (${resumenActual.ojo} ${etiquetaCorr} a ${resumenActual.distanciaCm} cm): AV lectura ${resumenActual.avSnellen} (logMAR ${resumenActual.avLogmar}), velocidad máx. ${resumenActual.velocidadMax} ppm, letra crítica ${resumenActual.letraCritica}.`;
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

  const tamanoPx = Math.max(12, Math.round((fraseActual?.m || 1) * (distanciaCm / 40) * 14));
  const mostrarPantallaPaciente = abierto && pantallaPaciente;

  if (mostrarPantallaPaciente && (etapa === 'leyendo' || etapa === 'errores')) {
    return (
      <div className="fixed inset-0 z-50 bg-white flex flex-col justify-between p-6 sm:p-12">
        <div className="flex justify-between items-center text-xs text-slate-400">
          <span>
            {ojo} · {agudezaFrase.snellen} a {distanciaCm} cm · frase {indiceFrase + 1} de {FRASES_LECTURA.length}
          </span>
          <button
            type="button"
            onClick={() => setPantallaPaciente(false)}
            className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 font-bold hover:bg-slate-100"
          >
            Salir de pantalla paciente
          </button>
        </div>

        <div className="my-auto max-w-4xl mx-auto text-center px-4">
          {etapa === 'leyendo' ? (
            <p
              style={{ fontSize: `${tamanoPx}px`, lineHeight: 1.45 }}
              className={`font-serif transition-opacity ${
                contraste === 'bajo' ? 'text-slate-400' : 'text-slate-950'
              }`}
            >
              {fraseActual.texto}
            </p>
          ) : (
            <div className="space-y-4">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                Toca las palabras en las que hubo error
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
          {etapa === 'leyendo' ? (
            <>
              {!leyendoActivo ? (
                <button
                  type="button"
                  onClick={comenzarCronometro}
                  className="px-6 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-sm"
                >
                  ▶ Empezar lectura
                </button>
              ) : (
                <button
                  type="button"
                  onClick={terminarLecturaFrase}
                  className="px-6 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm"
                >
                  ✓ Terminó
                </button>
              )}
              <button
                type="button"
                onClick={marcarNoPuedeLeer}
                className="px-4 py-2.5 rounded-xl border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-800 font-bold text-sm"
              >
                No puede leerla
              </button>
            </>
          ) : (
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
                onClick={() => confirmarErroresYSeguir(true)}
                className="px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 font-bold text-sm hover:bg-slate-100"
              >
                Terminar aquí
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
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl overflow-hidden my-auto">
        <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-base sm:text-lg font-black text-slate-900">📖 Cartilla de lectura</h3>
            <p className="text-xs text-slate-500">
              {pacienteNombre ? `Paciente: ${pacienteNombre} · ` : ''}Velocidad de lectura (ppm), agudeza cercana y letra crítica
            </p>
          </div>
          <button
            type="button"
            onClick={manejarCerrar}
            className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold"
          >
            Cerrar
          </button>
        </div>

        <div className="p-5 space-y-5">
          {etapa === 'config' && (
            <div className="space-y-4">
              <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 text-xs text-blue-900">
                Esta pantalla dibuja nítido hasta <strong>0.8M (20/40 a 40 cm)</strong>; las letras más chicas se verán pixeladas y no se muestran. Para medir más fino, usa una tablet o un celular calibrado.
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <span className="block font-bold text-slate-700 mb-1.5">Distancia de lectura</span>
                  <div className="flex gap-1.5">
                    {[33, 40, 50].map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setDistanciaCm(d)}
                        className={`flex-1 py-2 rounded-xl font-bold border ${
                          distanciaCm === d
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-slate-50 text-slate-700 border-slate-200'
                        }`}
                      >
                        {d} cm
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="block font-bold text-slate-700 mb-1.5">Ojo evaluado</span>
                  <div className="flex gap-1.5">
                    {['OD', 'OI', 'AO'].map((op) => (
                      <button
                        key={op}
                        type="button"
                        onClick={() => setOjo(op)}
                        className={`flex-1 py-2 rounded-xl font-bold border ${
                          ojo === op
                            ? 'bg-teal-700 text-white border-teal-700'
                            : 'bg-slate-50 text-slate-700 border-slate-200'
                        }`}
                      >
                        {op}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="block font-bold text-slate-700 mb-1.5">Corrección</span>
                  <div className="flex gap-1.5">
                    {[
                      { id: 'sin_lente', label: 'Sin lente' },
                      { id: 'con_lente', label: 'Con su lente' },
                    ].map((op) => (
                      <button
                        key={op.id}
                        type="button"
                        onClick={() => setCorreccion(op.id)}
                        className={`flex-1 py-2 rounded-xl font-bold border ${
                          correccion === op.id
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-slate-50 text-slate-700 border-slate-200'
                        }`}
                      >
                        {op.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="block font-bold text-slate-700 mb-1.5">Contraste</span>
                  <div className="flex gap-1.5">
                    {[
                      { id: 'normal', label: 'Normal' },
                      { id: 'bajo', label: 'Bajo (20%)' },
                    ].map((op) => (
                      <button
                        key={op.id}
                        type="button"
                        onClick={() => setContraste(op.id)}
                        className={`flex-1 py-2 rounded-xl font-bold border ${
                          contraste === op.id
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-slate-50 text-slate-700 border-slate-200'
                        }`}
                      >
                        {op.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="text-xs">
                <span className="block font-bold text-slate-700 mb-1.5">Empezar en tamaño</span>
                <div className="flex flex-wrap gap-1.5">
                  {['4M', '2.5M', '1.6M', '1M'].map((tam) => (
                    <button
                      key={tam}
                      type="button"
                      onClick={() => setInicioId(tam)}
                      className={`px-3.5 py-1.5 rounded-xl font-bold border ${
                        inicioId === tam
                          ? 'bg-teal-700 text-white border-teal-700'
                          : 'bg-slate-50 text-slate-700 border-slate-200'
                      }`}
                    >
                      {tam}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    iniciarPrueba();
                    setPantallaPaciente(true);
                  }}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-bold text-xs"
                >
                  🖥️ Pantalla del paciente
                </button>
                <button
                  type="button"
                  onClick={() => iniciarPrueba()}
                  className="px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-xs shadow-sm"
                >
                  Empezar lectura
                </button>
              </div>
            </div>
          )}

          {etapa === 'leyendo' && (
            <div className="space-y-4">
              <div className="flex flex-wrap justify-between items-center gap-2 text-xs text-slate-600">
                <span className="font-bold text-slate-900">
                  {ojo} · {correccion === 'con_lente' ? 'Con lente' : 'Sin lente'} · {fraseActual.id} ({agudezaFrase.snellen} a {distanciaCm} cm)
                </span>
                <span>
                  Frase {indiceFrase + 1} de {FRASES_LECTURA.length}
                </span>
              </div>

              <div className="p-6 rounded-2xl border border-slate-200 bg-slate-50 min-h-[150px] flex items-center justify-center text-center">
                <p
                  style={{ fontSize: `${tamanoPx}px`, lineHeight: 1.45 }}
                  className={`font-serif ${contraste === 'bajo' ? 'text-slate-400' : 'text-slate-950'}`}
                >
                  {fraseActual.texto}
                </p>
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
                    onClick={marcarNoPuedeLeer}
                    className="px-3.5 py-2 rounded-xl border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-800 font-bold text-xs"
                  >
                    No puede leerla
                  </button>
                  {!leyendoActivo ? (
                    <button
                      type="button"
                      onClick={comenzarCronometro}
                      className="px-5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-xs"
                    >
                      ▶ Empezar
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={terminarLecturaFrase}
                      className="px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs"
                    >
                      ✓ Terminó
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {etapa === 'errores' && (
            <div className="space-y-4">
              <div className="flex justify-between items-center text-xs">
                <span className="font-black text-slate-900">Toca las palabras que falló ({fraseActual.id})</span>
                <span className="text-slate-500">{palabrasFalladas.length} marcada(s)</span>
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

              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={() => confirmarErroresYSeguir(true)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 font-bold text-xs hover:bg-slate-50"
                >
                  Terminar aquí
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
          )}

          {etapa === 'resultado' && resumenActual && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="bg-teal-50 border border-teal-200 rounded-xl p-3">
                  <span className="text-teal-800 font-semibold block">Agudeza de lectura ({resumenActual.ojo})</span>
                  <strong className="text-lg font-black text-teal-950">
                    {resumenActual.avSnellen} <span className="text-xs font-bold">(logMAR {resumenActual.avLogmar})</span>
                  </strong>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                  <span className="text-slate-600 font-semibold block">Velocidad máxima</span>
                  <strong className="text-lg font-black text-slate-900">{resumenActual.velocidadMax} ppm</strong>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                  <span className="text-slate-600 font-semibold block">Letra crítica</span>
                  <strong className="text-lg font-black text-slate-900">{resumenActual.letraCritica}</strong>
                </div>
              </div>

              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 text-slate-700 border-b">
                    <tr>
                      <th className="p-2">Tamaño</th>
                      <th className="p-2">Snellen</th>
                      <th className="p-2">Velocidad</th>
                      <th className="p-2">Errores</th>
                    </tr>
                  </thead>
                  <tbody>
                    {resumenActual.detalles.map((d) => (
                      <tr key={d.id} className="border-b last:border-b-0">
                        <td className="p-2 font-bold text-slate-900">{d.id}</td>
                        <td className="p-2 text-slate-700">{d.snellen}</td>
                        <td className="p-2 font-semibold text-teal-800">{d.legible ? `${d.ppm} ppm` : 'No leída'}</td>
                        <td className="p-2 text-slate-600">{d.errores}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {historialSesion.length > 0 && (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-1 text-xs">
                  <p className="font-bold text-slate-700">Corridas de esta sesión:</p>
                  {historialSesion.map((h) => (
                    <p key={h.id} className="text-slate-600">
                      • <strong>{h.ojo}</strong> ({h.correccion === 'con_lente' ? 'con lente' : 'sin lente'} a {h.distanciaCm} cm):{' '}
                      <strong>{h.avSnellen}</strong> (logMAR {h.avLogmar}), {h.velocidadMax} ppm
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
                  Nueva medición
                </button>

                <div className="flex flex-wrap gap-2">
                  {resumenActual.ojo === 'OD' && (
                    <button
                      type="button"
                      onClick={() => iniciarPrueba('OI')}
                      className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs"
                    >
                      Seguir con OI →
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
                      onClick={() => onPasarAlExamen(historialSesion)}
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