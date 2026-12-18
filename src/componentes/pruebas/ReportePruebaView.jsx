// src/componentes/pruebas/ReportePruebaView.jsx
import React from 'react';
import {
  ESTADOS_TOPOGRAFIA,
  FICHA_REFERENCIA_D15,
  MAPA_FICHAS_D15,
  OPCIONES_DESLUMBRAMIENTO,
  PREGUNTAS_DESLUMBRAMIENTO,
  calcularHertel,
  evaluarDeslumbramiento,
  generarTextoWhatsAppPrueba,
  interpretarBicromatica,
} from '../../utilidades/pruebasAdicionales';

const TITULOS_PRUEBA = {
  bicromatica: 'Prueba Bicromática (Rojo – Verde)',
  farnsworthD15: 'Farnsworth D-15 (Visión del color)',
  deslumbramiento: 'Deslumbramiento y Visión Nocturna',
  hertel: 'Exoftalmometría (Hertel)',
  topografia: 'Topografía Corneal y Observaciones',
};

function normalizarTelefonoEcuador(telefono) {
  if (!telefono) return '';
  const soloDigitos = String(telefono).replace(/\D/g, '');
  if (!soloDigitos) return '';
  if (soloDigitos.startsWith('09') && soloDigitos.length === 10) {
    return `593${soloDigitos.slice(1)}`;
  }
  return soloDigitos;
}

export default function ReportePruebaView({
  tipoPrueba = 'bicromatica',
  pacienteNombre = 'Paciente',
  pacienteTelefono = '',
  optometrista = 'Optometrista VER+ ÓPTICA',
  fecha,
  pruebasAdicionales = {},
  onCerrar,
}) {
  const fechaFormateada = fecha
    ? new Date(fecha).toLocaleDateString('es-EC', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })
    : new Date().toLocaleDateString('es-EC', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      });

  const titulo = TITULOS_PRUEBA[tipoPrueba] || 'Informe de Prueba Clínica';

  const abrirWhatsApp = () => {
    const mensaje = generarTextoWhatsAppPrueba({
      tipoPrueba,
      pacienteNombre,
      pruebasAdicionales,
      fecha: fechaFormateada,
    });
    const tel = normalizarTelefonoEcuador(pacienteTelefono);
    const url = tel
      ? `https://wa.me/${tel}?text=${encodeURIComponent(mensaje)}`
      : `https://wa.me/?text=${encodeURIComponent(mensaje)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const imprimir = () => {
    window.print();
  };

  const cerrarPestana = () => {
    if (onCerrar) {
      onCerrar();
    } else {
      window.close();
    }
  };

  const renderContenido = () => {
    if (tipoPrueba === 'bicromatica') {
      const b = pruebasAdicionales.bicromatica || {};
      return (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Ojo Derecho (OD)
              </div>
              <div className="mt-1.5 text-lg font-bold text-slate-900">
                {interpretarBicromatica(b.od)}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Ojo Izquierdo (OI)
              </div>
              <div className="mt-1.5 text-lg font-bold text-slate-900">
                {interpretarBicromatica(b.oi)}
              </div>
            </div>
          </div>
          <p className="rounded-lg border border-blue-100 bg-blue-50 p-3 text-xs text-blue-900">
            <strong>Nota clínica:</strong> La prueba bicromática se utiliza para afinar la esfera
            mediante la aberración cromática del ojo. No diagnostica patología ocular.
          </p>
        </div>
      );
    }

    if (tipoPrueba === 'farnsworthD15') {
      const f = pruebasAdicionales.farnsworthD15 || {};
      const renderOjo = (label, data) => {
        if (!data) {
          return (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-500">
              {label}: Sin registrar
            </div>
          );
        }

        const esNormal = data.clasificacion === 'normal';
        const esLeve = data.clasificacion === 'errores_menores';

        return (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-bold text-slate-900">{label}</h3>
              <span
                className={`rounded-full px-3 py-1 text-xs font-semibold ${
                  esNormal
                    ? 'bg-emerald-100 text-emerald-800'
                    : esLeve
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-rose-100 text-rose-800'
                }`}
              >
                {data.etiqueta}
              </span>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="rounded-lg border border-slate-200 bg-white p-2.5">
                <div className="text-[11px] text-slate-500">Cruces</div>
                <div className="text-base font-bold text-slate-900">{data.cruces}</div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-white p-2.5">
                <div className="text-[11px] text-slate-500">Ángulo</div>
                <div className="text-base font-bold text-slate-900">{data.angulo}°</div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-white p-2.5">
                <div className="text-[11px] text-slate-500">Índice C-I</div>
                <div className="text-base font-bold text-slate-900">{data.cIndex}</div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-white p-2.5">
                <div className="text-[11px] text-slate-500">Índice S</div>
                <div className="text-base font-bold text-slate-900">{data.sIndex}</div>
              </div>
            </div>

            <div className="mt-4">
              <div className="mb-1.5 text-[11px] font-medium uppercase tracking-wide text-slate-500">
                Secuencia de fichas ordenada
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <div
                  className="flex h-7 w-7 items-center justify-center rounded border-2 border-slate-900 text-[9px] font-bold text-white"
                  style={{ backgroundColor: FICHA_REFERENCIA_D15.hex }}
                  title="Ficha de referencia"
                >
                  R
                </div>
                {(data.orden || []).map((id, idx) => (
                  <div
                    key={`${label}-${id}-${idx}`}
                    className="h-7 w-7 rounded border border-slate-300"
                    style={{ backgroundColor: MAPA_FICHAS_D15[id]?.hex || '#ccc' }}
                    title={`Posición ${idx + 1} (Ficha ${id})`}
                  />
                ))}
              </div>
            </div>
          </div>
        );
      };

      return (
        <div className="space-y-4">
          {renderOjo('Ojo Derecho (OD)', f.od)}
          {renderOjo('Ojo Izquierdo (OI)', f.oi)}
          <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            <strong>Nota clínica:</strong> La evaluación de color en pantalla es orientativa debido
            a las variaciones de calibración entre monitores. Si el resultado muestra alteración, se
            recomienda confirmar con fichas físicas estandarizadas.
          </p>
        </div>
      );
    }

    if (tipoPrueba === 'deslumbramiento') {
      const d = pruebasAdicionales.deslumbramiento || {};
      const evalD = evaluarDeslumbramiento(d);
      const etiquetaOpcion = (val) =>
        OPCIONES_DESLUMBRAMIENTO.find((o) => o.valor === val)?.etiqueta || 'Sin registrar';

      return (
        <div className="space-y-4">
          <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-slate-50">
            {PREGUNTAS_DESLUMBRAMIENTO.map((p) => (
              <div key={p.id} className="flex items-center justify-between gap-4 p-4">
                <span className="text-sm text-slate-800">{p.texto}</span>
                <span className="shrink-0 rounded-full bg-white px-3 py-1 text-xs font-semibold text-slate-900 shadow-sm ring-1 ring-slate-200">
                  {etiquetaOpcion(d[p.id])}
                </span>
              </div>
            ))}
          </div>

          <div
            className={`rounded-xl border p-4 text-sm font-semibold ${
              evalD.nivel === 'marcada'
                ? 'border-rose-200 bg-rose-50 text-rose-900'
                : evalD.nivel === 'leve'
                ? 'border-amber-200 bg-amber-50 text-amber-900'
                : 'border-emerald-200 bg-emerald-50 text-emerald-900'
            }`}
          >
            Interpretación: {evalD.interpretacion}
          </div>
        </div>
      );
    }

    if (tipoPrueba === 'hertel') {
      const h = pruebasAdicionales.hertel || {};
      const calc = calcularHertel(h.od, h.oi);
      return (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-center">
              <div className="text-xs text-slate-500">Base (mm)</div>
              <div className="mt-1 text-xl font-bold text-slate-900">{h.base || '-'}</div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-center">
              <div className="text-xs text-slate-500">OD (mm)</div>
              <div className="mt-1 text-xl font-bold text-slate-900">{h.od || '-'}</div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-center">
              <div className="text-xs text-slate-500">OI (mm)</div>
              <div className="mt-1 text-xl font-bold text-slate-900">{h.oi || '-'}</div>
            </div>
          </div>

          <div
            className={`rounded-xl border p-4 text-sm font-semibold ${
              calc.alerta
                ? 'border-rose-200 bg-rose-50 text-rose-900'
                : 'border-emerald-200 bg-emerald-50 text-emerald-900'
            }`}
          >
            Evaluación: {calc.texto}
          </div>

          {h.notas && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
              <strong>Observaciones:</strong> {h.notas}
            </div>
          )}
        </div>
      );
    }

    if (tipoPrueba === 'topografia') {
      const t = pruebasAdicionales.topografia || {};
      const estadoLabel =
        ESTADOS_TOPOGRAFIA.find((e) => e.valor === t.estado)?.etiqueta || 'No realizada';
      return (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Estado de topografía corneal
            </div>
            <div className="mt-1 text-lg font-bold text-slate-900">{estadoLabel}</div>
          </div>
          {t.observaciones && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
              <strong>Observaciones:</strong> {t.observaciones}
            </div>
          )}
        </div>
      );
    }

    return <p className="text-sm text-slate-600">No hay datos registrados para esta prueba.</p>;
  };

  return (
    <div className="min-h-screen bg-slate-100 px-4 py-6 text-slate-900 print:bg-white print:p-0">
      {/* Barra de acciones (oculta al imprimir) */}
      <div className="mx-auto mb-4 flex max-w-3xl flex-wrap items-center justify-between gap-2 print:hidden">
        <button
          type="button"
          onClick={cerrarPestana}
          className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 shadow-sm hover:bg-slate-50"
        >
          ← Volver al expediente
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={abrirWhatsApp}
            className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-emerald-500"
          >
            Enviar por WhatsApp
          </button>
          <button
            type="button"
            onClick={imprimir}
            className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-slate-800"
          >
            Imprimir informe
          </button>
        </div>
      </div>

      {/* Hoja clínica imprimible */}
      <article className="mx-auto max-w-3xl rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8 print:rounded-none print:border-0 print:shadow-none">
        {/* Encabezado */}
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5">
          <div>
            <div className="text-xl font-extrabold tracking-tight text-slate-900">
              VER+ ÓPTICA
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Informe clínico complementario
            </p>
          </div>
          <div className="text-right text-xs text-slate-600">
            <div className="font-semibold text-slate-900">{fechaFormateada}</div>
            <div>{optometrista}</div>
          </div>
        </header>

        {/* Datos del paciente */}
        <section className="my-5 rounded-xl bg-slate-50 px-4 py-3 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-slate-500">Paciente: </span>
              <span className="font-bold text-slate-900">{pacienteNombre}</span>
            </div>
            <div className="text-xs font-semibold uppercase tracking-wide text-indigo-700">
              {titulo}
            </div>
          </div>
        </section>

        {/* Resultado específico de la prueba */}
        <section className="my-6">{renderContenido()}</section>

        {/* Pie de firma */}
        <footer className="mt-10 border-t border-slate-200 pt-6 text-xs text-slate-500">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div>
              <p>Este documento complementa la evaluación optométrica integral.</p>
            </div>
            <div className="min-w-[180px] border-t border-slate-400 pt-1.5 text-center font-medium text-slate-700">
              Firma / Sello — {optometrista}
            </div>
          </div>
        </footer>
      </article>
    </div>
  );
}