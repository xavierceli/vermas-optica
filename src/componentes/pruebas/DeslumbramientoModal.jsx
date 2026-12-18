// src/componentes/pruebas/DeslumbramientoModal.jsx
import React, { useState } from 'react';
import {
  PREGUNTAS_DESLUMBRAMIENTO,
  OPCIONES_DESLUMBRAMIENTO,
  evaluarDeslumbramiento,
  hablarTexto,
} from '../../utilidades/pruebasAdicionales';

export default function DeslumbramientoModal({
  abierto,
  pacienteNombre,
  valoresIniciales,
  onGuardar,
  onCerrar,
}) {
  const [indice, setIndice] = useState(0); // 0..2 preguntas | 3 = resumen
  const [respuestas, setRespuestas] = useState({
    halos: valoresIniciales?.halos || '',
    faros: valoresIniciales?.faros || '',
    noche: valoresIniciales?.noche || '',
  });

  if (!abierto) return null;

  const enResumen = indice >= PREGUNTAS_DESLUMBRAMIENTO.length;
  const preguntaActual = PREGUNTAS_DESLUMBRAMIENTO[indice];
  const evaluacion = evaluarDeslumbramiento(respuestas);

  const responder = (valor) => {
    const actualizado = { ...respuestas, [preguntaActual.id]: valor };
    setRespuestas(actualizado);
    setIndice((prev) => prev + 1);
  };

  const anterior = () => {
    setIndice((prev) => Math.max(0, prev - 1));
  };

  const reiniciar = () => {
    setRespuestas({ halos: '', faros: '', noche: '' });
    setIndice(0);
  };

  const confirmarGuardar = () => {
    const evalFinal = evaluarDeslumbramiento(respuestas);
    onGuardar({
      ...respuestas,
      interpretacion: evalFinal.interpretacion,
      origen: 'digital',
      fecha: new Date().toISOString(),
    });
  };

  const etiquetaRespuesta = (valor) =>
    OPCIONES_DESLUMBRAMIENTO.find((o) => o.valor === valor)?.etiqueta || 'Sin responder';

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-slate-950 text-white"
      role="dialog"
      aria-modal="true"
      aria-label="Prueba de Deslumbramiento y Visión Nocturna"
    >
      {/* Barra superior */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-900 px-4 py-3">
        <div>
          <h2 className="text-base font-semibold tracking-tight sm:text-lg">
            Deslumbramiento y Visión Nocturna
          </h2>
          <p className="text-xs text-slate-400">
            Paciente: {pacienteNombre || 'Sin nombre'}
            {!enResumen && ` • Pregunta ${indice + 1} de ${PREGUNTAS_DESLUMBRAMIENTO.length}`}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {!enResumen && preguntaActual && (
            <button
              type="button"
              onClick={() => hablarTexto(preguntaActual.texto)}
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
      {!enResumen && preguntaActual ? (
        <div className="flex flex-1 flex-col items-center justify-center p-4">
          <div className="w-full max-w-2xl rounded-2xl border border-slate-800 bg-slate-900 p-6 text-center shadow-xl sm:p-8">
            {/* Indicador de progreso */}
            <div className="mx-auto mb-5 flex max-w-xs gap-2">
              {PREGUNTAS_DESLUMBRAMIENTO.map((p, i) => (
                <div
                  key={p.id}
                  className={`h-1.5 flex-1 rounded-full transition-colors ${
                    i <= indice ? 'bg-indigo-500' : 'bg-slate-700'
                  }`}
                />
              ))}
            </div>

            <span className="inline-block rounded-full bg-indigo-500/20 px-3 py-1 text-xs font-semibold text-indigo-200">
              Pregunta {indice + 1} de {PREGUNTAS_DESLUMBRAMIENTO.length}
            </span>

            <h3 className="mt-5 text-2xl font-semibold leading-snug text-white sm:text-3xl">
              {preguntaActual.texto}
            </h3>

            <div className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-3">
              {OPCIONES_DESLUMBRAMIENTO.map((opcion) => {
                const seleccionada = respuestas[preguntaActual.id] === opcion.valor;
                return (
                  <button
                    key={opcion.valor}
                    type="button"
                    onClick={() => responder(opcion.valor)}
                    className={`rounded-xl border px-4 py-4 text-base font-semibold transition ${
                      seleccionada
                        ? 'border-indigo-400 bg-indigo-600 text-white'
                        : opcion.valor === 'no'
                        ? 'border-emerald-500/50 bg-emerald-600/20 text-emerald-100 hover:bg-emerald-600/40'
                        : opcion.valor === 'a_veces'
                        ? 'border-amber-500/50 bg-amber-600/20 text-amber-100 hover:bg-amber-600/40'
                        : 'border-rose-500/50 bg-rose-600/20 text-rose-100 hover:bg-rose-600/40'
                    }`}
                  >
                    {opcion.etiqueta}
                  </button>
                );
              })}
            </div>

            <div className="mt-6 flex items-center justify-between">
              <button
                type="button"
                onClick={anterior}
                disabled={indice === 0}
                className="rounded-lg border border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
              >
                ← Anterior
              </button>
              <span className="text-xs text-slate-500">
                Toque una opción para avanzar
              </span>
            </div>
          </div>
        </div>
      ) : (
        /* Resumen antes de guardar */
        <div className="flex flex-1 flex-col items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-xl">
            <h3 className="text-lg font-semibold text-white">Resultado de la evaluación</h3>
            <p className="mt-1 text-xs text-slate-400">
              Revisa las respuestas antes de guardarlas en el expediente.
            </p>

            <div className="mt-5 space-y-2.5">
              {PREGUNTAS_DESLUMBRAMIENTO.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5"
                >
                  <span className="text-xs text-slate-300">{p.texto}</span>
                  <span className="shrink-0 rounded-md bg-slate-800 px-2.5 py-1 text-xs font-semibold text-white">
                    {etiquetaRespuesta(respuestas[p.id])}
                  </span>
                </div>
              ))}
            </div>

            <div
              className={`mt-4 rounded-xl border p-3.5 text-sm font-medium ${
                evaluacion.nivel === 'marcada'
                  ? 'border-rose-500/40 bg-rose-950/50 text-rose-200'
                  : evaluacion.nivel === 'leve'
                  ? 'border-amber-500/40 bg-amber-950/50 text-amber-200'
                  : 'border-emerald-500/40 bg-emerald-950/50 text-emerald-200'
              }`}
            >
              {evaluacion.interpretacion}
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