import { useEffect, useState } from 'react';
import { obtenerJornadaAbierta } from '../servicios/sincronizacionBloque1';

export default function AlertaCajaPendiente({ onIrACaja, mostrarModalInicial = false }) {
  const [jornadaPendiente, setJornadaPendiente] = useState(null);
  const [modalAbierto, setModalAbierto] = useState(false);

  useEffect(() => {
    let activo = true;
    obtenerJornadaAbierta()
      .then((res) => {
        if (!activo) return;
        if (res?.esDiaAnterior && res?.jornada) {
          setJornadaPendiente(res.jornada);
          if (mostrarModalInicial) {
            setModalAbierto(true);
          }
        } else {
          setJornadaPendiente(null);
          setModalAbierto(false);
        }
      })
      .catch(() => {});
    return () => {
      activo = false;
    };
  }, [mostrarModalInicial]);

  if (!jornadaPendiente) return null;

  return (
    <>
      <div className="bg-rose-50 border-b border-rose-200 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-sm">
        <div className="flex items-center gap-2 text-rose-900">
          <span className="inline-flex h-2.5 w-2.5 rounded-full bg-rose-600" />
          <span>
            <strong>Cierre de caja pendiente.</strong> La caja del{' '}
            <span className="underline">{jornadaPendiente.fecha}</span> sigue abierta. Hasta
            cerrarla no se recomienda registrar nuevos cobros ni abrir la caja de hoy.
          </span>
        </div>
        {typeof onIrACaja === 'function' && (
          <button
            type="button"
            onClick={onIrACaja}
            className="px-3 py-1 rounded-lg bg-rose-600 text-white font-medium hover:bg-rose-700 transition text-xs"
          >
            Cerrar caja
          </button>
        )}
      </div>

      {modalAbierto && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-200">
            <h3 className="text-lg font-bold text-slate-900">Hay un cierre de caja pendiente</h3>
            <p className="text-sm text-slate-600 mt-2">
              La caja del <strong>{jornadaPendiente.fecha}</strong> no se cerró. Mientras siga
              abierta conviene realizar el corte antes de operar el día de hoy.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalAbierto(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 text-sm font-medium hover:bg-slate-50"
              >
                Ahora no
              </button>
              {typeof onIrACaja === 'function' && (
                <button
                  type="button"
                  onClick={() => {
                    setModalAbierto(false);
                    onIrACaja();
                  }}
                  className="px-4 py-2 rounded-xl bg-rose-600 text-white text-sm font-semibold hover:bg-rose-700"
                >
                  Cerrar caja ahora
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}