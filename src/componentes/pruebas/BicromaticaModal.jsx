// src/componentes/pruebas/BicromaticaModal.jsx
import React, { useState } from 'react';
import {
  OPCIONES_BICROMATICA,
  interpretarBicromatica,
  hablarTexto,
} from '../../utilidades/pruebasAdicionales';

export default function BicromaticaModal({
  abierto,
  pacienteNombre,
  valoresIniciales,
  onGuardar,
  onCerrar,
}) {
  const [paso, setPaso] = useState('od'); // 'od' | 'oi' | 'resumen'
  const [resultados, setResultados] = useState({
    od: valoresIniciales?.od || '',
    oi: valoresIniciales?.oi || '',
  });

  if (!abierto) return null;

  const ojoActual = paso === 'od' ? 'OD (Ojo Derecho)' : 'OI (Ojo Izquierdo)';
  const instruccion =
    paso === 'od'
      ? 'Tape su ojo izquierdo sin presionarlo. Con su graduación puesta, mire ambos lados y diga en qué color se ven más negras las letras.'
      : 'Tape su ojo derecho sin presionarlo. Con su graduación puesta, mire ambos lados y diga en qué color se ven más negras las letras.';

  const seleccionar = (valor) => {
    const actualizado = { ...resultados, [paso]: valor };
    setResultados(actualizado);
    if (paso === 'od') {
      setPaso('oi');
    } else {
      setPaso('resumen');
    }
  };

  const confirmarGuardar = () => {
    onGuardar({
      od: resultados.od,
      oi: resultados.oi,
      origen: 'digital',
      fecha: new Date().toISOString(),
    });
  };

  const reiniciar = () => {
    setResultados({ od: '', oi: '' });
    setPaso('od');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-slate-950 text-white"
      role="dialog"
      aria-modal="true"
      aria-label="Prueba Bicromática Rojo Verde"
    >
      {/* Barra superior */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-900 px-4 py-3">
        <div>
          <h2 className="text-base font-semibold tracking-tight sm:text-lg">
            Prueba Bicromática (Rojo – Verde)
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

      {/* Contenido principal */}
      {paso !== 'resumen' ? (
        <div className="flex flex-1 flex-col overflow-y-auto">
          {/* Instrucción */}
          <div className="mx-auto w-full max-w-3xl px-4 py-3 text-center">
            <span className="inline-block rounded-full bg-indigo-500/20 px-3 py-1 text-xs font-semibold text-indigo-200">
              Paso {paso === 'od' ? '1 de 2' : '2 de 2'} — {ojoActual}
            </span>
            <p className="mt-2 text-sm text-slate-200 sm:text-base">{instruccion}</p>
          </div>

          {/* Pantalla dividida Rojo / Verde */}
          <div className="mx-auto grid w-full max-w-5xl flex-1 grid-cols-1 gap-0 px-4 pb-4 sm:grid-cols-2">
            {/* Lado Rojo */}
            <div
              className="flex min-h-[220px] flex-col items-center justify-center rounded-t-2xl p-6 text-black sm:rounded-l-2xl sm:rounded-tr-none"
              style={{ backgroundColor: '#d62828' }}
            >
              <div className="select-none text-center font-sans font-bold leading-none">
                <div className="text-6xl tracking-[0.22em] sm:text-7xl">Z O E</div>
                <div className="mt-6 flex items-center justify-center">
                  <div className="h-16 w-16 rounded-full border-[10px] border-black sm:h-20 sm:w-20" />
                </div>
              </div>
              <span className="mt-6 rounded bg-black/20 px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wider text-black">
                Rojo
              </span>
            </div>

            {/* Lado Verde */}
            <div
              className="flex min-h-[220px] flex-col items-center justify-center rounded-b-2xl p-6 text-black sm:rounded-r-2xl sm:rounded-bl-none"
              style={{ backgroundColor: '#2a9d46' }}
            >
              <div className="select-none text-center font-sans font-bold leading-none">
                <div className="text-6xl tracking-[0.22em] sm:text-7xl">Z O E</div>
                <div className="mt-6 flex items-center justify-center">
                  <div className="h-16 w-16 rounded-full border-[10px] border-black sm:h-20 sm:w-20" />
                </div>
              </div>
              <span className="mt-6 rounded bg-black/20 px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wider text-black">
                Verde
              </span>
            </div>
          </div>

          {/* Botones de respuesta */}
          <div className="border-t border-slate-800 bg-slate-900/95 px-4 py-4">
            <div className="mx-auto grid max-w-3xl grid-cols-1 gap-2.5 sm:grid-cols-3">
              {OPCIONES_BICROMATICA.map((opcion) => (
                <button
                  key={opcion.valor}
                  type="button"
                  onClick={() => seleccionar(opcion.valor)}
                  className={`rounded-xl border px-4 py-3 text-center text-sm font-semibold transition sm:text-base ${
                    opcion.valor === 'rojo'
                      ? 'border-red-500/60 bg-red-600/20 text-red-100 hover:bg-red-600/40'
                      : opcion.valor === 'verde'
                      ? 'border-emerald-500/60 bg-emerald-600/20 text-emerald-100 hover:bg-emerald-600/40'
                      : 'border-slate-500/60 bg-slate-700/60 text-white hover:bg-slate-600'
                  }`}
                >
                  {opcion.etiqueta}
                </button>
              ))}
            </div>

            {paso === 'oi' && (
              <div className="mt-3 text-center">
                <button
                  type="button"
                  onClick={() => setPaso('od')}
                  className="text-xs text-slate-400 underline hover:text-slate-200"
                >
                  Volver a OD
                </button>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Resumen antes de guardar */
        <div className="flex flex-1 flex-col items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-xl">
            <h3 className="text-lg font-semibold text-white">Resultado de la prueba</h3>
            <p className="mt-1 text-xs text-slate-400">
              Revisa las respuestas antes de guardarlas en el expediente.
            </p>

            <div className="mt-5 space-y-3">
              <div className="rounded-xl border border-slate-800 bg-slate-950 p-3.5">
                <div className="text-xs font-medium uppercase tracking-wide text-slate-400">
                  Ojo Derecho (OD)
                </div>
                <div className="mt-1 text-base font-semibold text-white">
                  {interpretarBicromatica(resultados.od)}
                </div>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-950 p-3.5">
                <div className="text-xs font-medium uppercase tracking-wide text-slate-400">
                  Ojo Izquierdo (OI)
                </div>
                <div className="mt-1 text-base font-semibold text-white">
                  {interpretarBicromatica(resultados.oi)}
                </div>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={reiniciar}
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