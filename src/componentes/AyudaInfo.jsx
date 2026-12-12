import { useEffect, useRef, useState } from 'react';

export default function AyudaInfo({
  titulo = 'Ayuda clínica',
  texto = '',
  posicion = 'abajo', // 'abajo' | 'izquierda' | 'derecha'
}) {
  const [abierto, setAbierto] = useState(false);
  const contenedorRef = useRef(null);

  useEffect(() => {
    if (!abierto) return undefined;
    const alHacerClicFuera = (e) => {
      if (contenedorRef.current && !contenedorRef.current.contains(e.target)) {
        setAbierto(false);
      }
    };
    const alPresionarEsc = (e) => {
      if (e.key === 'Escape') setAbierto(false);
    };
    document.addEventListener('mousedown', alHacerClicFuera);
    document.addEventListener('keydown', alPresionarEsc);
    return () => {
      document.removeEventListener('mousedown', alHacerClicFuera);
      document.removeEventListener('keydown', alPresionarEsc);
    };
  }, [abierto]);

  if (!texto) return null;

  const clasePosicion =
    posicion === 'izquierda'
      ? 'right-0 top-full mt-1.5'
      : posicion === 'derecha'
      ? 'left-0 top-full mt-1.5'
      : 'left-1/2 -translate-x-1/2 top-full mt-1.5';

  return (
    <span ref={contenedorRef} className="relative inline-flex items-center align-middle">
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setAbierto((prev) => !prev);
        }}
        aria-expanded={abierto}
        aria-label={`Ayuda: ${titulo}`}
        title={`¿Qué es ${titulo}? Pulsa para ver explicación`}
        className={`w-4 h-4 rounded-full text-[10px] font-black inline-flex items-center justify-center border transition shrink-0 ${
          abierto
            ? 'bg-teal-700 text-white border-teal-700'
            : 'bg-slate-100 hover:bg-teal-100 text-slate-600 hover:text-teal-900 border-slate-300'
        }`}
      >
        ?
      </button>

      {abierto && (
        <div
          role="tooltip"
          onClick={(e) => e.stopPropagation()}
          className={`absolute ${clasePosicion} z-50 w-64 sm:w-72 p-3 rounded-xl bg-slate-900 text-white shadow-xl border border-slate-700 text-left font-normal leading-relaxed space-y-1`}
        >
          <div className="flex items-start justify-between gap-2">
            <strong className="text-xs font-black text-teal-300">{titulo}</strong>
            <button
              type="button"
              onClick={() => setAbierto(false)}
              aria-label="Cerrar ayuda"
              className="text-slate-400 hover:text-white text-xs font-bold leading-none"
            >
              ✕
            </button>
          </div>
          <p className="text-[11px] text-slate-100">{texto}</p>
        </div>
      )}
    </span>
  );
}