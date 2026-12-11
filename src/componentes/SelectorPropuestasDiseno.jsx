import { useState, useEffect } from 'react';

const CLAVE_PROPUESTA_VISUAL = 'vermas_propuesta_visual_v2';

const PROPUESTAS_VISUALES = [
  {
    id: 'hibrido',
    numero: '1',
    nombre: 'Híbrido Clínico-Ejecutivo',
    resumen: 'Menú lateral oscuro + Lienzo blanco y Esmeralda',
    punto: '#0d9488',
  },
  {
    id: 'clinico',
    numero: '2',
    nombre: 'Clínico Claro',
    resumen: 'Todo claro • Blanco limpio y Esmeralda',
    punto: '#14b8a6',
  },
  {
    id: 'ejecutivo',
    numero: '3',
    nombre: 'Ejecutivo Linear',
    resumen: 'Menú oscuro + Índigo Cobalto',
    punto: '#4f46e5',
  },
  {
    id: 'boutique',
    numero: '4',
    nombre: 'Boutique de Autor',
    resumen: 'Editorial cálido + Verde Bosque y Bronce',
    punto: '#b45309',
  },
  {
    id: 'bento',
    numero: '5',
    nombre: 'Cristal Bento',
    resumen: 'Menú flotante tipo isla + Azul Zafiro',
    punto: '#0284c7',
  },
  {
    id: 'gabinete',
    numero: '6',
    nombre: 'Gabinete Oscuro',
    resumen: 'Alto contraste nocturno para refracción',
    punto: '#2dd4bf',
  },
];

function aplicarPropuestaVisualDOM(idPropuesta) {
  if (typeof document === 'undefined') return;
  const valida = PROPUESTAS_VISUALES.find((p) => p.id === idPropuesta) || PROPUESTAS_VISUALES[0];
  document.documentElement.dataset.propuestaVermas = valida.id;

  const styleTema = document.getElementById('vermas-tema-dinamico');
  if (styleTema && valida.id !== 'gabinete') {
    styleTema.textContent = '';
    document.documentElement.dataset.temaVermas = 'claro';
    document.body.style.backgroundColor = '';
    document.body.style.color = '';
  }
}

function leerPropuestaInicial() {
  try {
    if (typeof window === 'undefined') return 'hibrido';
    const guardada = window.localStorage.getItem(CLAVE_PROPUESTA_VISUAL);
    return PROPUESTAS_VISUALES.some((p) => p.id === guardada) ? guardada : 'hibrido';
  } catch {
    return 'hibrido';
  }
}

export default function SelectorPropuestasDiseno({ flotante = false }) {
  const [activa, setActiva] = useState(leerPropuestaInicial);
  const [abierto, setAbierto] = useState(false);

  useEffect(() => {
    aplicarPropuestaVisualDOM(activa);
  }, [activa]);

  const seleccionar = (id) => {
    setActiva(id);
    try {
      window.localStorage.setItem(CLAVE_PROPUESTA_VISUAL, id);
    } catch {
      /* Silencioso */
    }
    aplicarPropuestaVisualDOM(id);
  };

  const actual = PROPUESTAS_VISUALES.find((p) => p.id === activa) || PROPUESTAS_VISUALES[0];

  if (!abierto) {
    return (
      <div className={flotante ? 'fixed top-3 right-3 z-50' : 'hidden sm:block bg-slate-950/95 text-slate-200 px-4 py-1 border-b border-slate-800'}>
        <div className={flotante ? '' : 'max-w-[1440px] mx-auto flex items-center justify-end'}>
          <button
            type="button"
            onClick={() => setAbierto(true)}
            className={`inline-flex items-center gap-2 rounded-full text-[11px] font-bold transition-colors cursor-pointer ${
              flotante
                ? 'px-3 py-1.5 bg-slate-900 text-white shadow-md hover:bg-slate-800'
                : 'px-2.5 py-0.5 text-slate-300 hover:text-white'
            }`}
          >
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: actual.punto }}
            />
            <span>Estilo activo: {actual.nombre}</span>
            <span className="text-teal-400">Cambiar ▾</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <aside
      aria-label="Selector de propuestas de diseño visual"
      data-selector-propuestas="true"
      className={
        flotante
          ? 'fixed top-3 inset-x-3 sm:inset-x-auto sm:right-4 z-50 max-w-4xl bg-white/95 backdrop-blur-md border border-slate-300 rounded-2xl shadow-xl p-2.5'
          : 'bg-slate-950 text-white px-3 sm:px-6 py-2 border-b border-slate-800'
      }
    >
      <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className={`text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-md ${
              flotante ? 'bg-slate-900 text-white' : 'bg-teal-500/20 text-teal-300'
            }`}
          >
            Estilos Visuales
          </span>
          <span className={`text-xs font-semibold hidden xl:inline ${flotante ? 'text-slate-600' : 'text-slate-300'}`}>
            {actual.resumen}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {PROPUESTAS_VISUALES.map((p) => {
            const esActiva = p.id === activa;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => seleccionar(p.id)}
                title={p.resumen}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                  esActiva
                    ? flotante
                      ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                      : 'bg-teal-600 text-white border-teal-500 shadow-xs'
                    : flotante
                    ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
                    : 'bg-white/10 hover:bg-white/20 text-slate-200 border-white/10'
                }`}
              >
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: p.punto }}
                />
                <span>{p.numero}. {p.nombre}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setAbierto(false)}
            title="Minimizar barra de estilos"
            aria-label="Minimizar barra de estilos"
            className={`px-2 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
              flotante ? 'text-slate-500 hover:bg-slate-100' : 'text-slate-400 hover:text-white'
            }`}
          >
            Minimizar
          </button>
        </div>
      </div>
    </aside>
  );
}
