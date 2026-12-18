// src/componentes/pruebas/PanelPruebasAdicionales.jsx
import React, { Suspense, lazy, useState } from 'react';
import {
  ESTADOS_TOPOGRAFIA,
  OPCIONES_BICROMATICA,
  OPCIONES_DESLUMBRAMIENTO,
  PREGUNTAS_DESLUMBRAMIENTO,
  calcularHertel,
  estadoInicialPruebasAdicionales,
  evaluarDeslumbramiento,
  interpretarBicromatica,
} from '../../utilidades/pruebasAdicionales';

// Carga diferida para cuidar el tamaño del bundle inicial
const BicromaticaModal = lazy(() => import('./BicromaticaModal'));
const DeslumbramientoModal = lazy(() => import('./DeslumbramientoModal'));
const FarnsworthD15Modal = lazy(() => import('./FarnsworthD15Modal'));
const ReportePruebaView = lazy(() => import('./ReportePruebaView'));

function tieneDatosPrueba(tipo, datos) {
  if (!datos) return false;
  if (tipo === 'bicromatica') return Boolean(datos.od || datos.oi);
  if (tipo === 'farnsworthD15') return Boolean(datos.od || datos.oi);
  if (tipo === 'deslumbramiento') return Boolean(datos.halos || datos.faros || datos.noche);
  if (tipo === 'hertel') return Boolean(datos.base || datos.od || datos.oi);
  if (tipo === 'topografia') return Boolean(datos.estado && datos.estado !== 'no_realizada');
  return false;
}

export default function PanelPruebasAdicionales({
  valor,
  onChange,
  pacienteNombre = 'Paciente',
  pacienteTelefono = '',
  optometrista = 'Optometrista VER+ ÓPTICA',
}) {
  const pruebas = {
    ...estadoInicialPruebasAdicionales(),
    ...(valor || {}),
  };

  const [modalActivo, setModalActivo] = useState(null); // 'bicromatica' | 'farnsworthD15' | 'deslumbramiento' | null
  const [reporteActivo, setReporteActivo] = useState(null); // tipoPrueba | null
  const [conflicto, setConflicto] = useState(null); // { tipo, nuevosDatos } | null

  const actualizarSeccion = (seccion, cambios) => {
    const actualizado = {
      ...pruebas,
      [seccion]: {
        ...(pruebas[seccion] || {}),
        ...cambios,
      },
    };
    onChange?.(actualizado);
    return actualizado;
  };

  const guardarDesdeDigital = (tipo, nuevosDatos) => {
    setModalActivo(null);
    const yaTeniaDatos = tieneDatosPrueba(tipo, pruebas[tipo]);

    if (yaTeniaDatos) {
      setConflicto({ tipo, nuevosDatos });
      return;
    }

    actualizarSeccion(tipo, nuevosDatos);
    setReporteActivo(tipo);
  };

  const confirmarReemplazo = (reemplazar) => {
    if (!conflicto) return;
    const { tipo, nuevosDatos } = conflicto;
    setConflicto(null);
    if (reemplazar) {
      actualizarSeccion(tipo, nuevosDatos);
      setReporteActivo(tipo);
    }
  };

  const marcarTodoNormal = () => {
    const ahora = new Date().toISOString();
    const normal = {
      bicromatica: { od: 'igual', oi: 'igual', origen: 'manual', fecha: ahora },
      farnsworthD15: {
        od: pruebas.farnsworthD15?.od || null,
        oi: pruebas.farnsworthD15?.oi || null,
        origen: pruebas.farnsworthD15?.origen || 'manual',
        fecha: pruebas.farnsworthD15?.fecha || null,
      },
      deslumbramiento: {
        halos: 'no',
        faros: 'no',
        noche: 'no',
        interpretacion: 'Sin molestia significativa al deslumbramiento ni visión nocturna.',
        origen: 'manual',
        fecha: ahora,
      },
      hertel: {
        ...pruebas.hertel,
      },
      topografia: {
        estado: 'normal',
        observaciones: pruebas.topografia?.observaciones || '',
      },
    };
    onChange?.(normal);
  };

  const evalDeslumbramiento = evaluarDeslumbramiento(pruebas.deslumbramiento || {});
  const calcHertel = calcularHertel(pruebas.hertel?.od, pruebas.hertel?.oi);

  return (
    <section className="space-y-4">
      {/* Encabezado del módulo */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
        <div>
          <h3 className="text-sm font-bold text-slate-900 sm:text-base">
            Pruebas adicionales
          </h3>
          <p className="text-xs text-slate-500">
            Evaluaciones complementarias digitales y manuales con informe imprimible.
          </p>
        </div>
        <button
          type="button"
          onClick={marcarTodoNormal}
          className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
        >
          Marcar todo normal
        </button>
      </div>

      {/* 1. Prueba Bicromática */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-semibold text-slate-900">
              Prueba Bicromática (Rojo – Verde)
            </h4>
            <p className="text-xs text-slate-500">
              Afinación esférica monocular mediante aberración cromática.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setModalActivo('bicromatica')}
              className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500"
            >
              Aplicar prueba digital
            </button>
            {tieneDatosPrueba('bicromatica', pruebas.bicromatica) && (
              <button
                type="button"
                onClick={() => setReporteActivo('bicromatica')}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Ver informe
              </button>
            )}
          </div>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {['od', 'oi'].map((ojo) => (
            <div key={ojo}>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                {ojo === 'od' ? 'Ojo Derecho (OD)' : 'Ojo Izquierdo (OI)'}
              </label>
              <select
                value={pruebas.bicromatica?.[ojo] || ''}
                onChange={(e) =>
                  actualizarSeccion('bicromatica', {
                    [ojo]: e.target.value,
                    origen: 'manual',
                    fecha: new Date().toISOString(),
                  })
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 focus:border-indigo-500 focus:outline-none"
              >
                <option value="">Sin registrar</option>
                {OPCIONES_BICROMATICA.map((o) => (
                  <option key={o.valor} value={o.valor}>
                    {o.etiqueta}
                  </option>
                ))}
              </select>
              {pruebas.bicromatica?.[ojo] && (
                <p className="mt-1 text-[11px] text-slate-500">
                  {interpretarBicromatica(pruebas.bicromatica[ojo])}
                </p>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* 2. Farnsworth D-15 */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-semibold text-slate-900">
              Farnsworth D-15 (Visión del color)
            </h4>
            <p className="text-xs text-slate-500">
              Detección orientativa de deficiencias cromáticas (Protán, Deután, Tritán).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setModalActivo('farnsworthD15')}
              className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500"
            >
              Aplicar prueba digital
            </button>
            {tieneDatosPrueba('farnsworthD15', pruebas.farnsworthD15) && (
              <button
                type="button"
                onClick={() => setReporteActivo('farnsworthD15')}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Ver informe
              </button>
            )}
          </div>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {['od', 'oi'].map((ojo) => {
            const data = pruebas.farnsworthD15?.[ojo];
            return (
              <div
                key={ojo}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
              >
                <span className="font-semibold text-slate-700">
                  {ojo === 'od' ? 'OD: ' : 'OI: '}
                </span>
                {data ? (
                  <span className="text-slate-900">
                    {data.etiqueta} ({data.cruces} cruces • {data.angulo}° • C-I {data.cIndex})
                  </span>
                ) : (
                  <span className="text-slate-400">Sin registrar</span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. Deslumbramiento y visión nocturna */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-semibold text-slate-900">
              Deslumbramiento y visión nocturna
            </h4>
            <p className="text-xs text-slate-500">
              Cuestionario de 3 preguntas para valorar antirreflejante (AR) y superficie ocular.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setModalActivo('deslumbramiento')}
              className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500"
            >
              Aplicar cuestionario
            </button>
            {tieneDatosPrueba('deslumbramiento', pruebas.deslumbramiento) && (
              <button
                type="button"
                onClick={() => setReporteActivo('deslumbramiento')}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Ver informe
              </button>
            )}
          </div>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {PREGUNTAS_DESLUMBRAMIENTO.map((p) => (
            <div key={p.id}>
              <label className="mb-1 block text-[11px] font-medium text-slate-600">
                {p.texto}
              </label>
              <select
                value={pruebas.deslumbramiento?.[p.id] || ''}
                onChange={(e) => {
                  const nuevo = {
                    ...pruebas.deslumbramiento,
                    [p.id]: e.target.value,
                    origen: 'manual',
                    fecha: new Date().toISOString(),
                  };
                  const ev = evaluarDeslumbramiento(nuevo);
                  actualizarSeccion('deslumbramiento', {
                    ...nuevo,
                    interpretacion: ev.interpretacion,
                  });
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-800 focus:border-indigo-500 focus:outline-none"
              >
                <option value="">Sin registrar</option>
                {OPCIONES_DESLUMBRAMIENTO.map((o) => (
                  <option key={o.valor} value={o.valor}>
                    {o.etiqueta}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>

        {evalDeslumbramiento.nivel !== 'sin_datos' && (
          <p className="mt-2.5 text-xs font-medium text-slate-700">
            Interpretación: {evalDeslumbramiento.interpretacion}
          </p>
        )}
      </div>

      {/* 4. Exoftalmometría (Hertel) */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-semibold text-slate-900">
              Exoftalmometría (Hertel)
            </h4>
            <p className="text-xs text-slate-500">
              Registro manual con cálculo automático de asimetría orbitaria.
            </p>
          </div>
          {tieneDatosPrueba('hertel', pruebas.hertel) && (
            <button
              type="button"
              onClick={() => setReporteActivo('hertel')}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Ver informe
            </button>
          )}
        </div>

        <div className="mt-3 grid grid-cols-3 gap-3 sm:grid-cols-4">
          {[
            { campo: 'base', label: 'Base (mm)' },
            { campo: 'od', label: 'OD (mm)' },
            { campo: 'oi', label: 'OI (mm)' },
          ].map(({ campo, label }) => (
            <div key={campo}>
              <label className="mb-1 block text-xs font-medium text-slate-600">{label}</label>
              <input
                type="number"
                step="0.5"
                value={pruebas.hertel?.[campo] ?? ''}
                onChange={(e) => {
                  const val = e.target.value;
                  const nextOd = campo === 'od' ? val : pruebas.hertel?.od;
                  const nextOi = campo === 'oi' ? val : pruebas.hertel?.oi;
                  const calc = calcularHertel(nextOd, nextOi);
                  actualizarSeccion('hertel', {
                    [campo]: val,
                    asimetria: calc.asimetria,
                  });
                }}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800 focus:border-indigo-500 focus:outline-none"
                placeholder="ej. 18"
              />
            </div>
          ))}

          <div className="col-span-3 flex items-end sm:col-span-1">
            <div
              className={`w-full rounded-lg border px-3 py-2 text-xs font-semibold ${
                calcHertel.asimetria === null
                  ? 'border-slate-200 bg-slate-50 text-slate-400'
                  : calcHertel.alerta
                  ? 'border-rose-200 bg-rose-50 text-rose-800'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-800'
              }`}
            >
              {calcHertel.texto}
            </div>
          </div>
        </div>
      </div>

      {/* 5. Topografía corneal */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-sm font-semibold text-slate-900">
            Topografía corneal y observaciones
          </h4>
          {tieneDatosPrueba('topografia', pruebas.topografia) && (
            <button
              type="button"
              onClick={() => setReporteActivo('topografia')}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Ver informe
            </button>
          )}
        </div>

        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Estado</label>
            <select
              value={pruebas.topografia?.estado || 'no_realizada'}
              onChange={(e) => actualizarSeccion('topografia', { estado: e.target.value })}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 focus:border-indigo-500 focus:outline-none"
            >
              {ESTADOS_TOPOGRAFIA.map((e) => (
                <option key={e.valor} value={e.valor}>
                  {e.etiqueta}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Observaciones clínicas
            </label>
            <input
              type="text"
              value={pruebas.topografia?.observaciones || ''}
              onChange={(e) => actualizarSeccion('topografia', { observaciones: e.target.value })}
              placeholder="Notas adicionales del examen..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800 focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Diálogo de conflicto al reemplazar datos manuales previos */}
      {conflicto && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-base font-bold text-slate-900">
              ¿Reemplazar lo que ya estaba?
            </h3>
            <p className="mt-2 text-xs text-slate-600">
              Esta prueba ya tenía un registro previo. Elige si deseas conservar el anterior o
              guardar el nuevo resultado digital.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => confirmarReemplazo(false)}
                className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Dejar lo que estaba
              </button>
              <button
                type="button"
                onClick={() => confirmarReemplazo(true)}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
              >
                Poner lo de la prueba
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modales interactivos con carga diferida */}
      <Suspense fallback={null}>
        {modalActivo === 'bicromatica' && (
          <BicromaticaModal
            abierto
            pacienteNombre={pacienteNombre}
            valoresIniciales={pruebas.bicromatica}
            onGuardar={(datos) => guardarDesdeDigital('bicromatica', datos)}
            onCerrar={() => setModalActivo(null)}
          />
        )}

        {modalActivo === 'deslumbramiento' && (
          <DeslumbramientoModal
            abierto
            pacienteNombre={pacienteNombre}
            valoresIniciales={pruebas.deslumbramiento}
            onGuardar={(datos) => guardarDesdeDigital('deslumbramiento', datos)}
            onCerrar={() => setModalActivo(null)}
          />
        )}

        {modalActivo === 'farnsworthD15' && (
          <FarnsworthD15Modal
            abierto
            pacienteNombre={pacienteNombre}
            valoresIniciales={pruebas.farnsworthD15}
            onGuardar={(datos) => guardarDesdeDigital('farnsworthD15', datos)}
            onCerrar={() => setModalActivo(null)}
          />
        )}

        {reporteActivo && (
          <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-100">
            <ReportePruebaView
              tipoPrueba={reporteActivo}
              pacienteNombre={pacienteNombre}
              pacienteTelefono={pacienteTelefono}
              optometrista={optometrista}
              fecha={pruebas[reporteActivo]?.fecha}
              pruebasAdicionales={pruebas}
              onCerrar={() => setReporteActivo(null)}
            />
          </div>
        )}
      </Suspense>
    </section>
  );
}