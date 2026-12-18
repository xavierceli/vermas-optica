// src/componentes/pruebas/FarnsworthD15Modal.jsx
import React, { useMemo, useState } from 'react';
import {
  FICHA_REFERENCIA_D15,
  FICHAS_D15,
  MAPA_FICHAS_D15,
  calcularResultadoFarnsworthD15,
  hablarTexto,
} from '../../utilidades/pruebasAdicionales';

function mezclarFichas(lista) {
  const copia = [...lista];
  for (let i = copia.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copia[i], copia[j]] = [copia[j], copia[i]];
  }
  return copia;
}

export default function FarnsworthD15Modal({
  abierto,
  pacienteNombre,
  valoresIniciales,
  onGuardar,
  onCerrar,
}) {
  const [paso, setPaso] = useState('od'); // 'od' | 'oi' | 'resumen'
  const [semillaMezcla, setSemillaMezcla] = useState(1);
  const [ordenActual, setOrdenActual] = useState([]);
  const [resultados, setResultados] = useState({
    od: valoresIniciales?.od || null,
    oi: valoresIniciales?.oi || null,
  });

  const fichasDisponibles = useMemo(() => {
    // semillaMezcla fuerza una nueva mezcla al cambiar de ojo o reiniciar
    void semillaMezcla;
    return mezclarFichas(FICHAS_D15);
  }, [semillaMezcla]);

  if (!abierto) return null;

  const ojoActual = paso === 'od' ? 'OD (Ojo Derecho)' : 'OI (Ojo Izquierdo)';
  const instruccion =
    paso === 'od'
      ? 'Tape su ojo izquierdo sin presionarlo. Toque el color que más se parezca al último de la fila superior hasta completar las 15 fichas.'
      : 'Tape su ojo derecho sin presionarlo. Toque el color que más se parezca al último de la fila superior hasta completar las 15 fichas.';

  const restantes = fichasDisponibles.filter((f) => !ordenActual.includes(f.id));
  const completo = ordenActual.length === FICHAS_D15.length;

  const seleccionarFicha = (id) => {
    if (ordenActual.includes(id)) return;
    setOrdenActual((prev) => [...prev, id]);
  };

  const regresarUltima = () => {
    setOrdenActual((prev) => prev.slice(0, -1));
  };

  const quitarDesde = (indice) => {
    setOrdenActual((prev) => prev.slice(0, indice));
  };

  const limpiarOjoActual = () => {
    setOrdenActual([]);
  };

  const continuarPaso = () => {
    if (!completo) return;
    const calculado = calcularResultadoFarnsworthD15(ordenActual);
    const actualizado = { ...resultados, [paso]: calculado };
    setResultados(actualizado);
    setOrdenActual([]);
    setSemillaMezcla((s) => s + 1);

    if (paso === 'od') {
      setPaso('oi');
    } else {
      setPaso('resumen');
    }
  };

  const repetirTodo = () => {
    setResultados({ od: null, oi: null });
    setOrdenActual([]);
    setSemillaMezcla((s) => s + 1);
    setPaso('od');
  };

  const confirmarGuardar = () => {
    onGuardar({
      od: resultados.od,
      oi: resultados.oi,
      origen: 'digital',
      fecha: new Date().toISOString(),
    });
  };

  const colorEtiqueta = (clasificacion) => {
    if (clasificacion === 'normal') return 'text-emerald-300 bg-emerald-950/60 border-emerald-500/40';
    if (clasificacion === 'errores_menores') return 'text-amber-300 bg-amber-950/60 border-amber-500/40';
    return 'text-rose-300 bg-rose-950/60 border-rose-500/40';
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-slate-950 text-white"
      role="dialog"
      aria-modal="true"
      aria-label="Prueba de visión del color Farnsworth D-15"
    >
      {/* Barra superior */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-900 px-4 py-3">
        <div>
          <h2 className="text-base font-semibold tracking-tight sm:text-lg">
            Farnsworth D-15 (Visión del color)
          </h2>
          <p className="text-xs text-slate-400">
            Paciente: {pacienteNombre || 'Sin nombre'}
            {paso !== 'resumen' && ` • Evaluando: ${ojoActual}`}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {paso !== 'resumen' && (
            <button
              type="button"
              onClick={() => hablarTexto(instruccion)}
              className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-100 hover:bg-slate-700"
            >
              Escuchar
            </button>
          )}
          <button
            type="button"
            onClick={onCerrar}
            className="rounded-lg border border-slate-600 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
          >
            Salir (optometrista)
          </button>
        </div>
      </div>

      {paso !== 'resumen' ? (
        <div className="flex flex-1 flex-col overflow-y-auto px-4 py-4">
          <div className="mx-auto w-full max-w-5xl space-y-5">
            {/* Instrucción */}
            <div className="text-center">
              <span className="inline-block rounded-full bg-indigo-500/20 px-3 py-1 text-xs font-semibold text-indigo-200">
                Paso {paso === 'od' ? '1 de 2' : '2 de 2'} — {ojoActual} ({ordenActual.length}/15)
              </span>
              <p className="mt-2 text-sm text-slate-200 sm:text-base">{instruccion}</p>
            </div>

            {/* Fila ordenada (Referencia + fichas colocadas) */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium uppercase tracking-wide text-slate-400">
                  Secuencia ordenada (toque una ficha colocada para quitar desde ahí)
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={regresarUltima}
                    disabled={ordenActual.length === 0}
                    className="rounded-lg border border-slate-700 px-2.5 py-1 text-xs text-slate-200 hover:bg-slate-800 disabled:opacity-40"
                  >
                    Deshacer última
                  </button>
                  <button
                    type="button"
                    onClick={limpiarOjoActual}
                    disabled={ordenActual.length === 0}
                    className="rounded-lg border border-slate-700 px-2.5 py-1 text-xs text-slate-300 hover:bg-slate-800 disabled:opacity-40"
                  >
                    Reiniciar fila
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Ficha fija de referencia */}
                <div className="flex flex-col items-center">
                  <div
                    className="h-12 w-12 rounded-xl border-2 border-white shadow-md sm:h-14 sm:w-14"
                    style={{ backgroundColor: FICHA_REFERENCIA_D15.hex }}
                    title="Ficha de referencia fija"
                  />
                  <span className="mt-1 text-[10px] font-semibold text-white">Ref</span>
                </div>

                {/* Fichas colocadas */}
                {ordenActual.map((id, idx) => {
                  const ficha = MAPA_FICHAS_D15[id];
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => quitarDesde(idx)}
                      title="Toque para quitar esta ficha y las siguientes"
                      className="group flex flex-col items-center focus:outline-none"
                    >
                      <div
                        className="h-12 w-12 rounded-xl border border-slate-500/50 transition group-hover:scale-95 group-hover:border-white sm:h-14 sm:w-14"
                        style={{ backgroundColor: ficha.hex }}
                      />
                      <span className="mt-1 text-[10px] text-slate-400">#{idx + 1}</span>
                    </button>
                  );
                })}

                {/* Espacios vacíos restantes */}
                {Array.from({ length: FICHAS_D15.length - ordenActual.length }).map((_, i) => (
                  <div key={`vacio-${i}`} className="flex flex-col items-center">
                    <div className="h-12 w-12 rounded-xl border border-dashed border-slate-700 bg-slate-950/60 sm:h-14 sm:w-14" />
                    <span className="mt-1 text-[10px] text-slate-600">
                      #{ordenActual.length + i + 1}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Banco de fichas mezcladas */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
              <div className="mb-3 text-xs font-medium uppercase tracking-wide text-slate-400">
                Fichas disponibles ({restantes.length})
              </div>

              {restantes.length > 0 ? (
                <div className="flex flex-wrap gap-3">
                  {restantes.map((ficha) => (
                    <button
                      key={ficha.id}
                      type="button"
                      onClick={() => seleccionarFicha(ficha.id)}
                      aria-label={`Seleccionar ficha de color ${ficha.etiqueta}`}
                      className="h-14 w-14 rounded-xl border-2 border-transparent shadow-md transition hover:scale-105 hover:border-white active:scale-95 sm:h-16 sm:w-16"
                      style={{ backgroundColor: ficha.hex }}
                    />
                  ))}
                </div>
              ) : (
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/40 p-4 text-center text-sm text-emerald-200">
                  ¡Fila completa! Pulsa el botón para continuar.
                </div>
              )}
            </div>

            {/* Botón siguiente / finalizar ojo */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              {paso === 'oi' ? (
                <button
                  type="button"
                  onClick={() => {
                    setOrdenActual(resultados.od?.orden || []);
                    setPaso('od');
                  }}
                  className="rounded-lg border border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
                >
                  ← Volver a OD
                </button>
              ) : (
                <span className="text-xs text-slate-500">
                  Orden orientativo en pantalla (si sale alterado, confirmar con fichas físicas).
                </span>
              )}

              <button
                type="button"
                onClick={continuarPaso}
                disabled={!completo}
                className="rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
              >
                {paso === 'od' ? 'Continuar con OI →' : 'Ver resultado'}
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* Resumen antes de guardar */
        <div className="flex flex-1 flex-col items-center justify-center overflow-y-auto p-4">
          <div className="w-full max-w-2xl rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-xl">
            <h3 className="text-lg font-semibold text-white">Resultado Farnsworth D-15</h3>
            <p className="mt-1 text-xs text-slate-400">
              Prueba en pantalla orientativa; si muestra alteración, confirmar con fichas físicas.
            </p>

            <div className="mt-5 space-y-4">
              {(['od', 'oi']).map((ojo) => {
                const r = resultados[ojo];
                if (!r) return null;
                return (
                  <div
                    key={ojo}
                    className="rounded-xl border border-slate-800 bg-slate-950 p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-white">
                        {ojo === 'od' ? 'Ojo Derecho (OD)' : 'Ojo Izquierdo (OI)'}
                      </span>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${colorEtiqueta(
                          r.clasificacion
                        )}`}
                      >
                        {r.etiqueta}
                      </span>
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-slate-300 sm:grid-cols-4">
                      <div className="rounded-lg bg-slate-900 px-2.5 py-2">
                        <div className="text-slate-500">Cruces</div>
                        <div className="font-semibold text-white">{r.cruces}</div>
                      </div>
                      <div className="rounded-lg bg-slate-900 px-2.5 py-2">
                        <div className="text-slate-500">Ángulo</div>
                        <div className="font-semibold text-white">{r.angulo}°</div>
                      </div>
                      <div className="rounded-lg bg-slate-900 px-2.5 py-2">
                        <div className="text-slate-500">Índice C-I</div>
                        <div className="font-semibold text-white">{r.cIndex}</div>
                      </div>
                      <div className="rounded-lg bg-slate-900 px-2.5 py-2">
                        <div className="text-slate-500">Índice S</div>
                        <div className="font-semibold text-white">{r.sIndex}</div>
                      </div>
                    </div>

                    {/* Mini fila de colores ordenada */}
                    <div className="mt-3 flex flex-wrap items-center gap-1">
                      <div
                        className="h-5 w-5 rounded border border-white"
                        style={{ backgroundColor: FICHA_REFERENCIA_D15.hex }}
                        title="Ref"
                      />
                      {r.orden.map((id) => (
                        <div
                          key={`${ojo}-${id}`}
                          className="h-5 w-5 rounded"
                          style={{ backgroundColor: MAPA_FICHAS_D15[id]?.hex }}
                          title={`Ficha ${id}`}
                        />
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={repetirTodo}
                className="rounded-lg border border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800"
              >
                Repetir
              </button>
              <button
                type="button"
                onClick={onCerrar}
                className="rounded-lg border border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmarGuardar}
                className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
              >
                Guardar resultado
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}