import { useMemo, useState } from 'react';
import { abrirReportePruebaVisual } from '../utilidades/reportePruebaVisual.js';

const LAMINAS_ISHIHARA = [
  // Práctica (demostración: contraste cromático + luminancia)
  {
    id: 'practica',
    numero: 'Práctica',
    esPractica: true,
    numeroEsperado: '7',
    figuraEsperada: 'Círculo',
    tipo: 'practica',
    paletaFondo: ['#7a8a78', '#8c9c89', '#6b7b69', '#99a896'],
    paletaFigura: ['#e85d3f', '#f07148', '#d9482b', '#f5885b'],
  },
  // 1 - 4: Transformación (Protán / Deután confunden con otro número)
  {
    id: 'L1',
    numero: 1,
    numeroEsperado: '5',
    figuraEsperada: 'Triángulo',
    tipo: 'transformacion',
    ejeConfusion: 'protan_deutan',
    paletaFondo: ['#7b9e54', '#8eb063', '#698c44', '#a1bf73'],
    paletaFigura: ['#d96b43', '#e37e56', '#c75932', '#eb936c'],
  },
  {
    id: 'L2',
    numero: 2,
    numeroEsperado: '6',
    figuraEsperada: 'Cuadrado',
    tipo: 'transformacion',
    ejeConfusion: 'protan_deutan',
    paletaFondo: ['#c97b4b', '#d98e5d', '#b86839', '#e3a172'],
    paletaFigura: ['#6f9c5e', '#82ad70', '#5d8a4d', '#96bd84'],
  },
  {
    id: 'L3',
    numero: 3,
    numeroEsperado: '4',
    figuraEsperada: 'Estrella',
    tipo: 'transformacion',
    ejeConfusion: 'protan_deutan',
    paletaFondo: ['#739962', '#86ab75', '#618751', '#99bc88'],
    paletaFigura: ['#d66a47', '#e07d5b', '#c45836', '#e89272'],
  },
  {
    id: 'L4',
    numero: 4,
    numeroEsperado: '8',
    figuraEsperada: 'Círculo',
    tipo: 'transformacion',
    ejeConfusion: 'protan_deutan',
    paletaFondo: ['#c47f4d', '#d4925f', '#b36d3c', '#dfa474'],
    paletaFigura: ['#759c56', '#88ad68', '#638a45', '#9bbd7c'],
  },
  // 5 - 8: Desaparición (Vanishing: daltónico rojo-verde no ve figura)
  {
    id: 'L5',
    numero: 5,
    numeroEsperado: '3',
    figuraEsperada: 'Triángulo',
    tipo: 'desaparicion',
    ejeConfusion: 'protan_deutan',
    paletaFondo: ['#7c9668', '#8ea87a', '#6b8557', '#a0b88c'],
    paletaFigura: ['#c97459', '#d6866c', '#b86248', '#e09982'],
  },
  {
    id: 'L6',
    numero: 6,
    numeroEsperado: '9',
    figuraEsperada: 'Cuadrado',
    tipo: 'desaparicion',
    ejeConfusion: 'protan_deutan',
    paletaFondo: ['#bd7b5e', '#cc8d70', '#ad694d', '#d99f84'],
    paletaFigura: ['#78966b', '#8aa87d', '#67855a', '#9cb890'],
  },
  {
    id: 'L7',
    numero: 7,
    numeroEsperado: '2',
    figuraEsperada: 'Estrella',
    tipo: 'desaparicion',
    ejeConfusion: 'protan_deutan',
    paletaFondo: ['#819966', '#93ab78', '#708755', '#a4ba8b'],
    paletaFigura: ['#c77758', '#d4896b', '#b56547', '#de9c80'],
  },
  {
    id: 'L8',
    numero: 8,
    numeroEsperado: '5',
    figuraEsperada: 'Círculo',
    tipo: 'desaparicion',
    ejeConfusion: 'protan_deutan',
    paletaFondo: ['#ba7c5c', '#c98e6e', '#a86a4b', '#d6a082'],
    paletaFigura: ['#7d9669', '#8fa87b', '#6c8558', '#a0b88d'],
  },
  // 9 - 10: Clasificación diferencial Protán vs Deután
  {
    id: 'L9',
    numero: 9,
    numeroEsperado: '7',
    figuraEsperada: 'Triángulo',
    tipo: 'clasificacion_protan',
    ejeConfusion: 'protan',
    paletaFondo: ['#6b8578', '#7d978a', '#5a7367', '#8fa89c'],
    paletaFigura: ['#b85865', '#c76a77', '#a64754', '#d47f8b'],
  },
  {
    id: 'L10',
    numero: 10,
    numeroEsperado: '6',
    figuraEsperada: 'Cuadrado',
    tipo: 'clasificacion_deutan',
    ejeConfusion: 'deutan',
    paletaFondo: ['#7d8270', '#8f9482', '#6b705f', '#a1a694'],
    paletaFigura: ['#b86b7a', '#c77d8c', '#a65968', '#d4919f'],
  },
];

const OPCIONES_NUMEROS = ['2', '3', '4', '5', '6', '7', '8', '9'];
const OPCIONES_FIGURAS = ['Círculo', 'Triángulo', 'Cuadrado', 'Estrella'];

// Generador determinista de puntos pseudoisocromáticos (evita saltos visuales entre renders)
const crearSemilla = (seedInicial) => {
  let s = seedInicial % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
};

// Evalúa si un punto (nx, ny) en [-1, 1] cae dentro del glifo (número o figura)
const puntoDentroDeGlifo = (nx, ny, modo, valor) => {
  if (modo === 'figuras') {
    if (valor === 'Círculo') {
      const dist = Math.hypot(nx, ny);
      return dist <= 0.56 && dist >= 0.24;
    }
    if (valor === 'Cuadrado') {
      const ax = Math.abs(nx);
      const ay = Math.abs(ny);
      return ax <= 0.52 && ay <= 0.52 && !(ax <= 0.24 && ay <= 0.24);
    }
    if (valor === 'Triángulo') {
      const dentroExt = ny <= 0.48 && ny >= -0.54 + Math.abs(nx) * 1.65;
      const dentroInt = ny <= 0.24 && ny >= -0.22 + Math.abs(nx) * 1.65;
      return dentroExt && !dentroInt;
    }
    // Estrella
    const ang = Math.atan2(ny, nx);
    const r = Math.hypot(nx, ny);
    const radioEstrella = 0.42 + 0.18 * Math.cos(5 * ang);
    return r <= radioEstrella;
  }

  // Segmentos de 7 trazos para dígitos 2..9 con grosor de trazo pseudoisocromático
  const grosor = 0.125;
  const segTop = Math.abs(ny + 0.52) <= grosor && Math.abs(nx) <= 0.34;
  const segMid = Math.abs(ny) <= grosor && Math.abs(nx) <= 0.34;
  const segBot = Math.abs(ny - 0.52) <= grosor && Math.abs(nx) <= 0.34;
  const segTL = Math.abs(nx + 0.28) <= grosor && ny >= -0.56 && ny <= 0.04;
  const segTR = Math.abs(nx - 0.28) <= grosor && ny >= -0.56 && ny <= 0.04;
  const segBL = Math.abs(nx + 0.28) <= grosor && ny >= -0.04 && ny <= 0.56;
  const segBR = Math.abs(nx - 0.28) <= grosor && ny >= -0.04 && ny <= 0.56;

  const mapa = {
    '2': segTop || segTR || segMid || segBL || segBot,
    '3': segTop || segTR || segMid || segBR || segBot,
    '4': segTL || segMid || segTR || segBR,
    '5': segTop || segTL || segMid || segBR || segBot,
    '6': segTop || segTL || segMid || segBL || segBR || segBot,
    '7': segTop || segTR || segBR,
    '8': segTop || segTL || segTR || segMid || segBL || segBR || segBot,
    '9': segTop || segTL || segTR || segMid || segBR || segBot,
  };
  return Boolean(mapa[valor]);
};

const generarPuntosLamina = (lamina, modo, indiceOjo = 0) => {
  const rand = crearSemilla((typeof lamina.numero === 'number' ? lamina.numero * 97 : 17) + indiceOjo * 311 + (modo === 'figuras' ? 53 : 11));
  const puntos = [];
  const radios = [9.5, 7.6, 5.8, 4.3, 3.2];
  const R_DISCO = 128;

  for (const r of radios) {
    let intentos = 0;
    while (intentos < 480) {
      intentos += 1;
      const ang = rand() * Math.PI * 2;
      const dist = Math.sqrt(rand()) * (R_DISCO - r - 2);
      const x = Math.cos(ang) * dist;
      const y = Math.sin(ang) * dist;

      let choca = false;
      for (let i = 0; i < puntos.length; i += 1) {
        const p = puntos[i];
        const minD = p.r + r + 1.4;
        if ((p.x - x) ** 2 + (p.y - y) ** 2 < minD * minD) {
          choca = true;
          break;
        }
      }
      if (choca) continue;

      const valorObjetivo = modo === 'figuras' ? lamina.figuraEsperada : lamina.numeroEsperado;
      const esFigura = puntoDentroDeGlifo(x / R_DISCO, y / R_DISCO, modo, valorObjetivo);
      const paleta = esFigura ? lamina.paletaFigura : lamina.paletaFondo;
      const color = paleta[Math.floor(rand() * paleta.length)];
      puntos.push({ x: Number(x.toFixed(1)), y: Number(y.toFixed(1)), r, color });
    }
  }
  return puntos;
};

export default function PruebaVisionColorModal({
  abierto,
  onCerrar,
  onGuardarResultado,
  pacienteNombre = '',
}) {
  const [etapa, setEtapa] = useState('bienvenida'); // 'bienvenida' | 'checklist' | 'oclusion' | 'prueba' | 'resultado'
  const [modo, setModo] = useState('numeros'); // 'numeros' | 'figuras'
  const [checks, setChecks] = useState({ brillo: false, filtro: false });
  const [ojoActual, setOjoActual] = useState('OD'); // 'OD' | 'OI'
  const [laminaIdx, setLaminaIdx] = useState(0);
  const [respuestas, setRespuestas] = useState({ OD: [], OI: [] });

  const laminaActual = LAMINAS_ISHIHARA[laminaIdx] || LAMINAS_ISHIHARA[0];
  const puntosSvg = useMemo(
    () => generarPuntosLamina(laminaActual, modo, ojoActual === 'OD' ? 1 : 2),
    [laminaActual, modo, ojoActual]
  );

  const resumenClinico = useMemo(() => {
    const evaluarOjo = (lista = []) => {
      const diagnosticas = lista.filter((r) => !r.esPractica);
      const aciertos = diagnosticas.filter((r) => r.acerto).length;
      const fallosProtan = diagnosticas.filter((r) => !r.acerto && r.ejeConfusion === 'protan').length;
      const fallosDeutan = diagnosticas.filter((r) => !r.acerto && r.ejeConfusion === 'deutan').length;
      const alterado = diagnosticas.length > 0 && aciertos < 8;

      let diagnostico = 'Normal';
      if (alterado) {
        if (aciertos <= 2) diagnostico = 'Discromatopsia severa / Acromatopsia';
        else if (fallosProtan > fallosDeutan) diagnostico = 'Déficit rojo-verde (Protán)';
        else if (fallosDeutan > fallosProtan) diagnostico = 'Déficit rojo-verde (Deután)';
        else diagnostico = 'Déficit rojo-verde (Protán / Deután)';
      }

      return {
        aciertos,
        total: 10,
        alterado,
        diagnostico,
        laminas: diagnosticas,
      };
    };

    const od = evaluarOjo(respuestas.OD);
    const oi = evaluarOjo(respuestas.OI);
    const asimetriaAdquirida = Math.abs(od.aciertos - oi.aciertos) >= 3;
    const algunoAlterado = od.alterado || oi.alterado || asimetriaAdquirida;

    let veredicto = 'Distingues los colores como la mayoría';
    let subtitulo = 'Sin signos de daltonismo rojo-verde en ninguno de los dos ojos.';
    if (asimetriaAdquirida && (!od.alterado || !oi.alterado)) {
      veredicto = 'Asimetría de visión cromática entre ambos ojos';
      subtitulo = `Diferencia marcada entre OD (${od.aciertos}/10) y OI (${oi.aciertos}/10). Descartar alteración adquirida del nervio óptico o mácula.`;
    } else if (algunoAlterado) {
      veredicto = 'Alteración en la percepción de colores detectada';
      subtitulo = `OD: ${od.aciertos}/10 (${od.diagnostico}) · OI: ${oi.aciertos}/10 (${oi.diagnostico}).`;
    }

    return {
      od,
      oi,
      asimetriaAdquirida,
      algunoAlterado,
      veredicto,
      subtitulo,
    };
  }, [respuestas]);

  if (!abierto) return null;

  const iniciarOjo = (ojo) => {
    setOjoActual(ojo);
    setLaminaIdx(0);
    setEtapa('oclusion');
  };

  const responderLamina = (respuestaElegida) => {
    const esperado = modo === 'figuras' ? laminaActual.figuraEsperada : laminaActual.numeroEsperado;
    const acerto = respuestaElegida === esperado;

    const registro = {
      numero: laminaActual.numero,
      esPractica: Boolean(laminaActual.esPractica),
      esperado,
      respuesta: respuestaElegida,
      acerto,
      ejeConfusion: laminaActual.ejeConfusion || '',
    };

    setRespuestas((prev) => ({
      ...prev,
      [ojoActual]: [...prev[ojoActual], registro],
    }));

    if (laminaIdx + 1 < LAMINAS_ISHIHARA.length) {
      setLaminaIdx((i) => i + 1);
      return;
    }

    if (ojoActual === 'OD') {
      iniciarOjo('OI');
    } else {
      setEtapa('resultado');
    }
  };

  const abrirReporteEnNuevaVentana = () => {
    abrirReportePruebaVisual({
      tituloPrueba: 'Visión de color (Test de Ishihara)',
      pacienteNombre: pacienteNombre || 'Paciente',
      alterado: resumenClinico.algunoAlterado,
      tituloVeredicto: resumenClinico.veredicto,
      subtituloVeredicto: resumenClinico.subtitulo,
      tipoVisual: 'color',
      datosVisuales: {
        odAciertos: resumenClinico.od.aciertos,
        oiAciertos: resumenClinico.oi.aciertos,
        odLaminas: resumenClinico.od.laminas,
        oiLaminas: resumenClinico.oi.laminas,
      },
      queSigue: resumenClinico.algunoAlterado
        ? 'Se recomienda evaluación optométrica/oftalmológica complementaria (test de Farnsworth D-15 o anomaloscopía) y evitar filtros tintados sin prescripción clínica.'
        : 'Tus resultados están dentro de lo esperado. Si notas cambios nuevos al distinguir colores en un solo ojo, consulta nuevamente.',
      queEvalua:
        'La capacidad de distinguir los colores rojo y verde mediante 10 láminas pseudoisocromáticas calibradas por ojo. Permite detectar discromatopsias congénitas (Protán / Deután) o alteraciones adquiridas.',
      textoWhatsapp: `Hola ${pacienteNombre || ''}, resultado de Visión de Color (Ishihara) en VER+ Óptica: OD ${resumenClinico.od.aciertos}/10 (${resumenClinico.od.diagnostico}) · OI ${resumenClinico.oi.aciertos}/10 (${resumenClinico.oi.diagnostico}).`,
    });
  };

  const guardarYCerrar = () => {
    onGuardarResultado?.({
      odAciertos: resumenClinico.od.aciertos,
      oiAciertos: resumenClinico.oi.aciertos,
      odDiagnostico: resumenClinico.od.diagnostico,
      oiDiagnostico: resumenClinico.oi.diagnostico,
      asimetriaAdquirida: resumenClinico.asimetriaAdquirida,
      alterado: resumenClinico.algunoAlterado,
      veredicto: resumenClinico.veredicto,
    });
    setRespuestas({ OD: [], OI: [] });
    setEtapa('bienvenida');
    onCerrar?.();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Prueba digital de visión de color (Ishihara)"
      className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
    >
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl overflow-hidden my-auto">
        {/* Cabecera */}
        <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
          <div>
            <h3 className="text-base sm:text-lg font-black text-slate-900">
              Visión de color (Test de Ishihara)
            </h3>
            <p className="text-xs text-slate-500">
              10 láminas por ojo · Normal ≥ 8/10 láminas · Detecta déficit rojo-verde (Protán / Deután)
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setRespuestas({ OD: [], OI: [] });
              setEtapa('bienvenida');
              onCerrar?.();
            }}
            className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold"
          >
            Cerrar
          </button>
        </div>

        {/* ETAPA 1: BIENVENIDA Y ELECCIÓN DE MODO */}
        {etapa === 'bienvenida' && (
          <div className="p-6 text-center space-y-5">
            <div className="space-y-1.5">
              <h4 className="text-xl font-black text-slate-900">
                Hola{pacienteNombre ? `, ${pacienteNombre}` : ''}
              </h4>
              <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto">
                Vas a ver círculos hechos de puntos de colores con un número o figura escondido. Primero con un ojo y luego con el otro.
              </p>
            </div>

            <div className="space-y-2 max-w-md mx-auto">
              <p className="text-xs font-bold text-slate-700">Elige cómo hacerla:</p>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setModo('numeros')}
                  className={`p-3.5 rounded-2xl border-2 text-left transition ${
                    modo === 'numeros'
                      ? 'border-teal-600 bg-teal-50/70 text-teal-950'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <strong className="block text-sm font-black">Con números</strong>
                  <span className="text-[11px] text-slate-500">Si conoce los números</span>
                </button>
                <button
                  type="button"
                  onClick={() => setModo('figuras')}
                  className={`p-3.5 rounded-2xl border-2 text-left transition ${
                    modo === 'figuras'
                      ? 'border-teal-600 bg-teal-50/70 text-teal-950'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <strong className="block text-sm font-black">Con figuras</strong>
                  <span className="text-[11px] text-slate-500">Niños o quien no lee números</span>
                </button>
              </div>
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

        {/* ETAPA 2: CHECKLIST DE PANTALLA */}
        {etapa === 'checklist' && (
          <div className="p-6 space-y-5 text-xs">
            <h4 className="text-base font-black text-slate-900">Antes de empezar, revisa estas dos cosas</h4>
            <div className="space-y-2.5">
              <label className="flex items-start gap-3 p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 cursor-pointer">
                <input
                  type="checkbox"
                  checked={checks.brillo}
                  onChange={(e) => setChecks((p) => ({ ...p, brillo: e.target.checked }))}
                  className="mt-0.5 accent-teal-700 w-4 h-4"
                />
                <span className="font-semibold text-slate-800">
                  Subí el brillo de la pantalla al máximo y estoy con buena luz.
                </span>
              </label>
              <label className="flex items-start gap-3 p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 cursor-pointer">
                <input
                  type="checkbox"
                  checked={checks.filtro}
                  onChange={(e) => setChecks((p) => ({ ...p, filtro: e.target.checked }))}
                  className="mt-0.5 accent-teal-700 w-4 h-4"
                />
                <span className="font-semibold text-slate-800">
                  Apagué el modo nocturno, el filtro de luz azul, «True Tone» y el modo de lectura.
                </span>
              </label>
            </div>
            <div className="flex justify-between items-center pt-2">
              <button
                type="button"
                onClick={() => setChecks({ brillo: true, filtro: true })}
                className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 font-bold"
              >
                Marcar todo listo
              </button>
              <button
                type="button"
                disabled={!checks.brillo || !checks.filtro}
                onClick={() => {
                  setRespuestas({ OD: [], OI: [] });
                  iniciarOjo('OD');
                }}
                className="px-6 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold disabled:opacity-40"
              >
                Listo, empezar
              </button>
            </div>
          </div>
        )}

        {/* ETAPA 3: INSTRUCCIÓN DE OCLUSIÓN */}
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
            <p className="text-xs text-slate-600 max-w-md mx-auto">
              Mira las láminas con el ojo {ojoActual === 'OD' ? 'derecho' : 'izquierdo'} a una distancia cómoda (~50–75 cm).
            </p>
            <button
              type="button"
              onClick={() => setEtapa('prueba')}
              className="px-6 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-sm"
            >
              Ya, empezar con {ojoActual}
            </button>
          </div>
        )}

        {/* ETAPA 4: LÁMINAS PSEUDOISOCROMÁTICAS */}
        {etapa === 'prueba' && (
          <div className="p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between text-xs">
              <span className="font-black text-teal-900">
                {ojoActual === 'OD' ? 'Ojo derecho (OD)' : 'Ojo izquierdo (OI)'}
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-slate-100 font-bold text-slate-700">
                {laminaActual.esPractica ? 'Práctica' : `Lámina ${laminaActual.numero} de 10`}
              </span>
            </div>

            {/* Disco SVG pseudoisocromático */}
            <div className="flex justify-center py-1">
              <svg
                viewBox="-140 -140 280 280"
                className="w-60 h-60 sm:w-64 sm:h-64 rounded-full bg-slate-50 border border-slate-200 shadow-inner"
              >
                {puntosSvg.map((p, idx) => (
                  <circle key={idx} cx={p.x} cy={p.y} r={p.r} fill={p.color} />
                ))}
              </svg>
            </div>

            <div className="space-y-2.5">
              <p className="text-center text-xs font-bold text-slate-700">
                {modo === 'figuras' ? '¿Qué figura ves?' : '¿Qué número ves?'}
              </p>

              {modo === 'numeros' ? (
                <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
                  {OPCIONES_NUMEROS.map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => responderLamina(num)}
                      className="py-2.5 rounded-xl border border-slate-300 bg-slate-50 hover:bg-teal-700 hover:text-white font-black text-base text-slate-900 transition"
                    >
                      {num}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {OPCIONES_FIGURAS.map((fig) => (
                    <button
                      key={fig}
                      type="button"
                      onClick={() => responderLamina(fig)}
                      className="py-2.5 px-3 rounded-xl border border-slate-300 bg-slate-50 hover:bg-teal-700 hover:text-white font-bold text-xs text-slate-900 transition"
                    >
                      {fig}
                    </button>
                  ))}
                </div>
              )}

              <div className="flex justify-center pt-1">
                <button
                  type="button"
                  onClick={() => responderLamina('Nada')}
                  className="px-5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs"
                >
                  No veo nada
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ETAPA 5: RESULTADO Y REPORTE EN NUEVA VENTANA */}
        {etapa === 'resultado' && (
          <div className="p-6 text-center space-y-5 text-xs">
            <div className="space-y-1">
              <h4 className="text-lg font-black text-slate-900">
                ¡Listo{pacienteNombre ? `, ${pacienteNombre}` : ''}!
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
                Color: OD {resumenClinico.od.aciertos}/10 ({resumenClinico.od.diagnostico}) · OI{' '}
                {resumenClinico.oi.aciertos}/10 ({resumenClinico.oi.diagnostico})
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