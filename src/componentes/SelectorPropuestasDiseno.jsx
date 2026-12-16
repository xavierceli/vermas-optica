import { useState, useEffect, useLayoutEffect } from 'react';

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
    if (typeof window === 'undefined') return 'bento';
    const guardada = window.localStorage.getItem(CLAVE_PROPUESTA_VISUAL);
    return PROPUESTAS_VISUALES.some((p) => p.id === guardada) ? guardada : 'bento';
  } catch {
    return 'bento';
  }
}

export default function SelectorPropuestasDiseno({ flotante = false }) {
  const [activa, setActiva] = useState(leerPropuestaInicial);
  const [abierto, setAbierto] = useState(false);

  useLayoutEffect(() => {
    aplicarPropuestaVisualDOM(activa);
  }, [activa]);

  useEffect(() => {
    if (!abierto) return undefined;
    const cerrarConEscape = (evento) => {
      if (evento.key === 'Escape') setAbierto(false);
    };
    window.addEventListener('keydown', cerrarConEscape);
    return () => window.removeEventListener('keydown', cerrarConEscape);
  }, [abierto]);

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
      <div className={flotante ? 'fixed top-3 right-3 z-50' : 'relative shrink-0'}>
        <button
          type="button"
          onClick={() => setAbierto(true)}
          aria-label={`Cambiar apariencia. Estilo actual: ${actual.nombre}`}
          aria-expanded={abierto}
          aria-haspopup="true"
          title={`Apariencia: ${actual.nombre}`}
          className={`inline-flex items-center gap-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
            flotante
              ? 'px-3 py-1.5 bg-slate-900 text-white shadow-md hover:bg-slate-800'
              : 'px-2.5 py-2 bg-white text-slate-700 border border-slate-200 hover:bg-slate-50 hover:border-slate-300'
          }`}
        >
          <span
            className="w-2 h-2 rounded-full shrink-0"
            style={{ backgroundColor: actual.punto }}
            aria-hidden="true"
          />
          <span>{flotante ? `Estilo: ${actual.nombre}` : 'Apariencia'}</span>
        </button>
      </div>
    );
  }

  return (
    <div className={flotante ? 'fixed top-3 right-3 z-50' : 'relative shrink-0'}>
      <button
        type="button"
        onClick={() => setAbierto((anterior) => !anterior)}
        aria-label={`Cerrar selector de apariencia. Estilo actual: ${actual.nombre}`}
        aria-expanded={abierto}
        aria-haspopup="true"
        title={`Apariencia: ${actual.nombre}`}
        className={`inline-flex items-center gap-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
          flotante
            ? 'px-3 py-1.5 bg-slate-900 text-white shadow-md hover:bg-slate-800'
            : 'px-2.5 py-2 bg-white text-slate-700 border border-slate-200 hover:bg-slate-50 hover:border-slate-300'
        }`}
      >
        <span
          className="w-2 h-2 rounded-full shrink-0"
          style={{ backgroundColor: actual.punto }}
          aria-hidden="true"
        />
        <span>{flotante ? `Estilo: ${actual.nombre}` : 'Apariencia'}</span>
      </button>
      <aside
        aria-label="Selector de propuestas de diseño visual"
        data-selector-propuestas="true"
        className={
          flotante
            ? 'w-[min(92vw,38rem)] max-h-[75vh] overflow-y-auto bg-white/95 backdrop-blur-md border border-slate-300 rounded-2xl shadow-xl p-4'
            : 'absolute right-0 top-full mt-2 z-50 w-[min(92vw,38rem)] max-h-[75vh] overflow-y-auto bg-white border border-slate-200 rounded-2xl shadow-xl p-4'
        }
      >
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <span
            className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-md bg-slate-100 text-slate-600"
          >
            Apariencia
          </span>
          <span className="text-xs font-semibold text-slate-600">
            {actual.resumen}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {PROPUESTAS_VISUALES.map((p) => {
            const esActiva = p.id === activa;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => seleccionar(p.id)}
                title={p.resumen}
                aria-pressed={esActiva}
                className={`inline-flex items-center gap-2 px-3 py-2.5 rounded-xl text-left text-xs font-bold transition-all cursor-pointer border ${
                  esActiva
                    ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                    : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200'
                }`}
              >
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: p.punto }}
                />
                <span className="min-w-0">{p.numero}. {p.nombre}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setAbierto(false)}
            title="Cerrar selector de apariencia"
            aria-label="Cerrar selector de apariencia"
            className="justify-self-end px-3 py-1.5 rounded-lg text-xs font-bold text-slate-600 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      </div>
      </aside>
    </div>
  );
}
