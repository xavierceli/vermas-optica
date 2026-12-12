import { useEffect, useMemo, useState } from 'react';
import { safeString } from '../utilidades.js';

const formatearConSigno = (num) => {
  if (Math.abs(num) < 0.001) return '0.00';
  return `${num > 0 ? '+' : ''}${num.toFixed(2)}`;
};

const generarRangoDioptrias = (min, max, paso = 0.25) => {
  const lista = [];
  const pasosTotales = Math.round((max - min) / paso);
  for (let i = 0; i <= pasosTotales; i += 1) {
    const val = Number((min + i * paso).toFixed(2));
    lista.push({
      valor: formatearConSigno(val),
      num: val,
    });
  }
  return lista;
};

const VALORES_ESFERA = generarRangoDioptrias(-20, 20, 0.25);
const VALORES_CILINDRO = generarRangoDioptrias(-10, 6, 0.25);
const VALORES_ADICION = generarRangoDioptrias(0.5, 4.0, 0.25);
const VALORES_PRISMA = Array.from({ length: 60 }, (_, idx) => {
  const val = Number(((idx + 1) * 0.25).toFixed(2));
  return { valor: val.toFixed(2), num: val };
});
const VALORES_DNP = Array.from({ length: 33 }, (_, idx) => {
  const val = Number((24 + idx * 0.5).toFixed(1));
  return { valor: val.toFixed(1), num: val };
});
const VALORES_EJE = Array.from({ length: 180 }, (_, idx) => {
  const grado = idx + 1;
  return { valor: String(grado), num: grado, esMultiplo5: grado % 5 === 0 };
});

const TITULOS_CAMPO = {
  esfera: 'Esfera (D)',
  cilindro: 'Cilindro (D)',
  eje: 'Eje (°)',
  adicion: 'Adición (D)',
  dnp: 'DNP monocular (mm)',
  prisma: 'Prisma (Δ)',
};

export default function SelectorDioptriasModal({
  abierto,
  campo, // { tipo: 'esfera' | 'cilindro' | 'eje' | 'adicion' | 'dnp' | 'prisma', ojo: 'od' | 'oi', nombreCampo: string, valorActual: string }
  onCerrar,
  onSeleccionar,
}) {
  const [filtroSigno, setFiltroSigno] = useState('todos'); // 'todos' | 'positivos' | 'plano' | 'negativos'
  const [rangoEje, setRangoEje] = useState('multiplos5'); // 'multiplos5' | '1-60' | '61-120' | '121-180'
  const [busqueda, setBusqueda] = useState('');

  useEffect(() => {
    if (!abierto) return undefined;
    const manejarTecla = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCerrar?.();
      }
    };
    window.addEventListener('keydown', manejarTecla);
    return () => window.removeEventListener('keydown', manejarTecla);
  }, [abierto, onCerrar]);

  const tipo = campo?.tipo || 'esfera';
  const ojoLabel = campo?.ojo === 'oi' ? 'Ojo Izquierdo (OI)' : 'Ojo Derecho (OD)';
  const valorActualLimpio = safeString(campo?.valorActual).trim();

  const opcionesFiltradas = useMemo(() => {
    const q = safeString(busqueda).trim().toLowerCase();

    if (tipo === 'eje') {
      return VALORES_EJE.filter((item) => {
        if (q) return item.valor.includes(q);
        if (rangoEje === '1-60') return item.num >= 1 && item.num <= 60;
        if (rangoEje === '61-120') return item.num >= 61 && item.num <= 120;
        if (rangoEje === '121-180') return item.num >= 121 && item.num <= 180;
        return item.esMultiplo5 || item.num === 1 || item.num === 180;
      });
    }

    if (tipo === 'adicion') {
      return VALORES_ADICION.filter((item) => !q || item.valor.includes(q));
    }

    if (tipo === 'dnp') {
      return VALORES_DNP.filter((item) => !q || item.valor.includes(q));
    }

    if (tipo === 'prisma') {
      return VALORES_PRISMA.filter((item) => !q || item.valor.includes(q));
    }

    const base = tipo === 'cilindro' ? VALORES_CILINDRO : VALORES_ESFERA;
    return base.filter((item) => {
      if (q) return item.valor.includes(q);
      if (filtroSigno === 'positivos') return item.num > 0;
      if (filtroSigno === 'negativos') return item.num < 0;
      if (filtroSigno === 'plano') return Math.abs(item.num) < 0.001;
      return true;
    });
  }, [tipo, filtroSigno, rangoEje, busqueda]);

  if (!abierto || !campo) return null;

  const elegir = (val) => {
    setBusqueda('');
    setFiltroSigno('todos');
    setRangoEje('multiplos5');
    onSeleccionar?.(campo.nombreCampo, val);
    onCerrar?.();
  };

  const aplicarTextoDirecto = (e) => {
    e.preventDefault();
    const limpio = safeString(busqueda).trim();
    if (!limpio) return;
    const num = parseFloat(limpio);
    if (!Number.isNaN(num)) {
      if (tipo === 'eje') {
        const grado = Math.max(1, Math.min(180, Math.round(num)));
        elegir(String(grado));
        return;
      }
      if (tipo === 'dnp') {
        elegir(num.toFixed(1));
        return;
      }
      if (tipo === 'prisma') {
        elegir(Math.abs(num).toFixed(2));
        return;
      }
      elegir(formatearConSigno(num));
      return;
    }
    elegir(limpio);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Selector rápido de ${TITULOS_CAMPO[tipo] || tipo}`}
      onClick={onCerrar}
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl overflow-hidden flex flex-col max-h-[88vh]"
      >
        {/* Cabecera */}
        <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
          <div>
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-teal-700 block">
              {ojoLabel}
            </span>
            <h3 className="text-base font-black text-slate-900">
              Seleccionar {TITULOS_CAMPO[tipo] || tipo}
            </h3>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => elegir('')}
              className="px-3 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-800 text-xs font-bold"
            >
              Dejar vacío
            </button>
            <button
              type="button"
              onClick={onCerrar}
              className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold"
            >
              Cerrar
            </button>
          </div>
        </div>

        {/* Barra de filtros y entrada rápida */}
        <div className="px-4 py-2.5 bg-white border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
          {(tipo === 'esfera' || tipo === 'cilindro') && (
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200">
              {[
                { id: 'todos', label: 'Todos' },
                { id: 'negativos', label: 'Negativos (−)' },
                { id: 'plano', label: '0.00' },
                { id: 'positivos', label: 'Positivos (+)' },
              ].map((op) => (
                <button
                  key={op.id}
                  type="button"
                  onClick={() => setFiltroSigno(op.id)}
                  className={`px-2.5 py-1 rounded-md font-bold text-[11px] transition ${
                    filtroSigno === op.id
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {op.label}
                </button>
              ))}
            </div>
          )}

          {tipo === 'eje' && (
            <div className="inline-flex flex-wrap rounded-lg bg-slate-100 p-0.5 border border-slate-200">
              {[
                { id: 'multiplos5', label: 'Cada 5°' },
                { id: '1-60', label: '1°–60°' },
                { id: '61-120', label: '61°–120°' },
                { id: '121-180', label: '121°–180°' },
              ].map((op) => (
                <button
                  key={op.id}
                  type="button"
                  onClick={() => setRangoEje(op.id)}
                  className={`px-2.5 py-1 rounded-md font-bold text-[11px] transition ${
                    rangoEje === op.id
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {op.label}
                </button>
              ))}
            </div>
          )}

          <form onSubmit={aplicarTextoDirecto} className="flex items-center gap-1.5 ml-auto">
            <input
              type="text"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder={tipo === 'eje' ? 'Ej: 95' : 'Ej: -1.75'}
              aria-label="Filtrar o escribir valor exacto"
              className="w-28 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-slate-50 text-slate-900 font-bold text-xs outline-none focus:ring-2 focus:ring-teal-500"
            />
            <button
              type="submit"
              className="px-2.5 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white font-bold text-xs"
            >
              Aplicar
            </button>
          </form>
        </div>

        {/* Cuadrícula de valores */}
        <div className="p-4 overflow-y-auto grid grid-cols-4 sm:grid-cols-6 gap-1.5 text-xs">
          {opcionesFiltradas.map((item) => {
            const esActual = valorActualLimpio === item.valor;
            const esNegativo = typeof item.num === 'number' && item.num < 0 && tipo !== 'eje';
            const esPositivo = typeof item.num === 'number' && item.num > 0 && tipo !== 'eje' && tipo !== 'dnp' && tipo !== 'prisma';
            return (
              <button
                key={item.valor}
                type="button"
                onClick={() => elegir(item.valor)}
                className={`py-2 px-1.5 rounded-xl font-mono font-bold border text-center transition ${
                  esActual
                    ? 'bg-teal-700 text-white border-teal-800 shadow-xs'
                    : esNegativo
                    ? 'bg-rose-50/50 text-rose-950 border-rose-200/80 hover:bg-rose-100'
                    : esPositivo
                    ? 'bg-blue-50/50 text-blue-950 border-blue-200/80 hover:bg-blue-100'
                    : 'bg-slate-50 text-slate-900 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {tipo === 'eje' ? `${item.valor}°` : item.valor}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}