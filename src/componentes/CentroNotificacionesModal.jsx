import { createPortal } from 'react-dom';

export default function CentroNotificacionesModal({
  esOscuro,
  noAtendidas,
  atendidasVigentes,
  todasNotif,
  tipoCentro,
  setTipoCentro,
  filtroCentro,
  setFiltroCentro,
  notificacionesFiltradasCentro,
  marcarNotifAtendida,
  onCerrar,
}) {
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-centro-notificaciones"
      className="fixed inset-0 z-[70] overflow-y-auto overscroll-contain bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
      onClick={(e) => e.target === e.currentTarget && onCerrar()}
    >
      <div
        data-modal-centro-notif="true"
        style={{
          backgroundColor: esOscuro ? '#111827' : '#ffffff',
          color: esOscuro ? '#f3f4f6' : '#0f172a',
          borderColor: esOscuro ? '#374151' : '#cbd5e1',
        }}
        className="rounded-2xl shadow-2xl border w-full max-w-6xl max-h-[calc(100dvh-1rem)] sm:max-h-[calc(100dvh-2rem)] min-h-0 overflow-hidden flex flex-col"
      >
        <div
          style={{ borderColor: esOscuro ? '#1e293b' : '#e2e8f0' }}
          className="px-4 sm:px-6 py-3 sm:py-4 border-b flex justify-between items-center gap-3 shrink-0"
        >
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onCerrar}
              style={{
                backgroundColor: esOscuro ? '#1e293b' : '#f1f5f9',
                color: esOscuro ? '#f3f4f6' : '#0f172a',
                borderColor: esOscuro ? '#374151' : '#cbd5e1',
              }}
              className="px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer"
            >
              ← Volver
            </button>
            <div>
              <h3 id="titulo-centro-notificaciones" className="text-lg font-black">Centro de notificaciones</h3>
              <p style={{ color: esOscuro ? '#94a3b8' : '#64748b' }} className="text-xs">
                Lo que atiendes en la campana queda archivado aquí en el historial.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar centro de notificaciones"
            title="Cerrar"
            style={{
              backgroundColor: esOscuro ? '#1e293b' : '#f1f5f9',
              color: esOscuro ? '#e2e8f0' : '#334155',
              borderColor: esOscuro ? '#475569' : '#cbd5e1',
            }}
            className="shrink-0 w-9 h-9 rounded-xl border text-xl font-bold leading-none hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-400"
          >
            ×
          </button>
        </div>

        <div className="p-4 sm:p-6 max-h-[calc(100dvh-7rem)] overflow-y-auto overscroll-contain space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div
              style={{
                backgroundColor: esOscuro ? '#1e293b' : '#f8fafc',
                borderColor: esOscuro ? '#334155' : '#e2e8f0',
              }}
              className="p-4 rounded-xl border"
            >
              <p style={{ color: esOscuro ? '#94a3b8' : '#64748b' }} className="text-[11px] font-bold uppercase">
                Por atender
              </p>
              <p className="text-2xl font-black mt-0.5">{noAtendidas.length}</p>
            </div>
            <div
              style={{
                backgroundColor: esOscuro ? '#1e293b' : '#fffbeb',
                borderColor: esOscuro ? '#78350f' : '#fde68a',
              }}
              className="p-4 rounded-xl border"
            >
              <p style={{ color: esOscuro ? '#fcd34d' : '#92400e' }} className="text-[11px] font-bold uppercase">
                Requieren acción
              </p>
              <p style={{ color: esOscuro ? '#fde68a' : '#78350f' }} className="text-2xl font-black mt-0.5">
                {noAtendidas.filter((n) => n.requiereAccion).length}
              </p>
            </div>
            <div
              style={{
                backgroundColor: esOscuro ? '#1e293b' : '#ecfdf5',
                borderColor: esOscuro ? '#065f46' : '#a7f3d0',
              }}
              className="p-4 rounded-xl border"
            >
              <p style={{ color: esOscuro ? '#6ee7b7' : '#065f46' }} className="text-[11px] font-bold uppercase">
                Atendidas
              </p>
              <p style={{ color: esOscuro ? '#a7f3d0' : '#064e3b' }} className="text-2xl font-black mt-0.5">
                {atendidasVigentes.length}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-[13rem_minmax(0,1fr)] gap-4 sm:gap-5 items-start">
            <div
              style={{
                backgroundColor: esOscuro ? '#1e293b' : '#f8fafc',
                borderColor: esOscuro ? '#334155' : '#e2e8f0',
              }}
              className="p-3 rounded-xl border space-y-1"
            >
              <p style={{ color: esOscuro ? '#94a3b8' : '#64748b' }} className="px-2 py-1 text-[10px] font-extrabold uppercase tracking-wider">
                Tipo
              </p>
              {[
                { id: 'todas', label: `Todas (${todasNotif.length})` },
                { id: 'examenes', label: `Exámenes (${todasNotif.filter((n) => n.categoria === 'examenes').length})` },
                { id: 'citas', label: `Citas (${todasNotif.filter((n) => n.categoria === 'citas').length})` },
                { id: 'laboratorio', label: `Laboratorio (${todasNotif.filter((n) => n.categoria === 'laboratorio').length})` },
              ].map((cat) => {
                const activo = tipoCentro === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setTipoCentro(cat.id)}
                    style={{
                      backgroundColor: activo ? '#0f766e' : 'transparent',
                      color: activo ? '#ffffff' : (esOscuro ? '#cbd5e1' : '#334155'),
                    }}
                    className="w-full text-left px-3 py-2 rounded-lg text-xs font-bold transition cursor-pointer"
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>

            <div className="space-y-3 min-w-0">
              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: 'por_atender', label: `Por atender (${noAtendidas.length})` },
                  { id: 'todas', label: `Todas (${todasNotif.length})` },
                  { id: 'atendidas', label: `Atendidas (${atendidasVigentes.length})` },
                ].map((f) => {
                  const activo = filtroCentro === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setFiltroCentro(f.id)}
                      style={{
                        backgroundColor: activo ? '#0f766e' : (esOscuro ? '#1f2937' : '#ffffff'),
                        color: activo ? '#ffffff' : (esOscuro ? '#cbd5e1' : '#475569'),
                        borderColor: activo ? 'transparent' : (esOscuro ? '#334155' : '#cbd5e1'),
                      }}
                      className="px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer"
                    >
                      {f.label}
                    </button>
                  );
                })}
              </div>

              <div className="space-y-2.5">
                {notificacionesFiltradasCentro.length === 0 ? (
                  <div
                    style={{
                      backgroundColor: esOscuro ? '#1e293b' : '#f8fafc',
                      borderColor: esOscuro ? '#334155' : '#e2e8f0',
                      color: esOscuro ? '#94a3b8' : '#64748b',
                    }}
                    className="p-8 rounded-xl border text-center text-xs font-medium"
                  >
                    No hay notificaciones en esta vista.
                  </div>
                ) : (
                  notificacionesFiltradasCentro.map((n) => (
                    <div
                      key={n.id}
                      style={{
                        backgroundColor: esOscuro ? '#1e293b' : '#f8fafc',
                        borderColor: esOscuro ? '#334155' : '#e2e8f0',
                      }}
                      className="p-4 rounded-xl border flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <strong className="text-sm">{n.titulo}</strong>
                          {n.requiereAccion && (
                            <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-extrabold uppercase">
                              Requiere acción
                            </span>
                          )}
                        </div>
                        <p style={{ color: esOscuro ? '#cbd5e1' : '#475569' }} className="text-xs">
                          {n.detalle}
                        </p>
                        <p style={{ color: '#94a3b8' }} className="text-[11px]">
                          {n.fecha}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          marcarNotifAtendida(n.id);
                          onCerrar();
                          n.onAccion();
                        }}
                        style={{
                          backgroundColor: esOscuro ? '#0f766e' : '#0f172a',
                          color: '#ffffff',
                        }}
                        className="px-4 py-2 rounded-xl text-xs font-bold shrink-0 cursor-pointer"
                      >
                        {n.botonTexto}
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
