import { useState, useEffect, useMemo } from 'react';
import { localDb, nowIso } from './localDb';
import { hoyISO } from './fichaClinica';
import { safeString } from './utilidades';
import { mostrarAviso } from './avisos';
import { clasificarSeguimientoPacientes, formatearTelefonoWhatsAppEC } from './recallOptico';
import { IconoRecall, IconoAgenda, IconoPedidos, IconoClinica } from './componentes/Iconos.jsx';

const KEY_CONTACTADOS_CRM = 'crm_recall_contactados_v1';

export default function SeguimientoPacientes({
  historial = [],
  pedidos = [],
  onIniciarConsulta,
  onAbrirPedido,
  onIrAAgenda,
}) {
  const hoy = hoyISO();
  const [categoria, setCategoria] = useState('recall_anual');
  const [busqueda, setBusqueda] = useState('');
  const [ocultarContactados, setOcultarContactados] = useState(false);
  const [contactados, setContactados] = useState({});

  useEffect(() => {
    let activo = true;
    localDb.meta
      .get(KEY_CONTACTADOS_CRM)
      .then((row) => {
        if (activo && row?.value && typeof row.value === 'object') {
          setContactados(row.value);
        }
      })
      .catch(() => {});
    return () => {
      activo = false;
    };
  }, []);

  const marcarContactado = async (idItem) => {
    const nuevo = { ...contactados, [idItem]: hoy };
    setContactados(nuevo);
    await localDb.meta.put({ key: KEY_CONTACTADOS_CRM, value: nuevo, updatedAt: nowIso() }).catch(() => {});
  };

  const abrirWhatsApp = (item) => {
    const tel = formatearTelefonoWhatsAppEC(item.telefono);
    if (!tel) {
      mostrarAviso('Este paciente no tiene un número celular válido registrado.', 'warning');
      return;
    }
    void marcarContactado(item.id);
    const url = `https://wa.me/${tel}?text=${encodeURIComponent(item.mensajeWhatsApp)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const crm = useMemo(
    () => clasificarSeguimientoPacientes({ historial, pedidos, hoy }),
    [historial, pedidos, hoy]
  );

  const tabs = [
    {
      id: 'recall_anual',
      titulo: 'Control Anual (+11 meses)',
      sub: 'Pacientes para renovar examen',
      conteo: crm.recallAnual.length,
      acento: 'teal',
    },
    {
      id: 'sin_compra',
      titulo: 'Recetas sin Compra',
      sub: 'Exámenes recientes sin pedido',
      conteo: crm.recetasSinCompra.length,
      acento: 'emerald',
    },
    {
      id: 'adaptacion',
      titulo: 'Adaptación Post-Entrega',
      sub: 'Progresivos y medidas altas (5-30d)',
      conteo: crm.adaptacionPostEntrega.length,
      acento: 'indigo',
    },
    {
      id: 'retiros_saldos',
      titulo: 'Retiros y Saldos',
      sub: 'Listos en óptica o por cobrar',
      conteo: crm.listosYPorCobrar.length,
      acento: 'amber',
    },
  ];

  const listaActiva = useMemo(() => {
    const mapa = {
      recall_anual: crm.recallAnual,
      sin_compra: crm.recetasSinCompra,
      adaptacion: crm.adaptacionPostEntrega,
      retiros_saldos: crm.listosYPorCobrar,
    };
    const base = mapa[categoria] || [];
    const q = safeString(busqueda).trim().toLowerCase();
    return base.filter((item) => {
      if (ocultarContactados && contactados[item.id]) return false;
      if (!q) return true;
      return (
        safeString(item.nombre).toLowerCase().includes(q) ||
        safeString(item.cedula).toLowerCase().includes(q) ||
        safeString(item.telefono).includes(q)
      );
    });
  }, [crm, categoria, busqueda, ocultarContactados, contactados]);

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl shadow-xs border border-slate-200/90 p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-2xl bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-700 shrink-0">
              <IconoRecall className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[11px] font-extrabold uppercase tracking-widest text-teal-700">
                CRM Clínico y Fidelización
              </span>
              <h2 className="text-xl sm:text-2xl font-black text-slate-900">
                Seguimiento y Recall por WhatsApp
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                Recupera pacientes anuales, convierte recetas pendientes en ventas y acompaña la adaptación de lentes progresivos.
              </p>
            </div>
          </div>

          {typeof onIrAAgenda === 'function' && (
            <button
              type="button"
              onClick={onIrAAgenda}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold shadow-xs transition-colors"
            >
              <IconoAgenda className="w-4 h-4" />
              <span>Abrir Agenda</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {tabs.map((t) => {
            const activo = categoria === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setCategoria(t.id)}
                className={`text-left p-4 rounded-2xl border transition-all cursor-pointer ${
                  activo
                    ? 'bg-teal-700 text-white border-teal-700 shadow-sm'
                    : 'bg-slate-50/70 hover:bg-slate-100/80 text-slate-800 border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={`text-xs font-extrabold ${activo ? 'text-teal-100' : 'text-slate-600'}`}>
                    {t.titulo}
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-black tabular-nums ${
                      activo ? 'bg-white/20 text-white' : 'bg-white border border-slate-200 text-slate-900'
                    }`}
                  >
                    {t.conteo}
                  </span>
                </div>
                <p className={`text-[11px] mt-1 ${activo ? 'text-teal-100/90' : 'text-slate-500'}`}>
                  {t.sub}
                </p>
              </button>
            );
          })}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-1">
          <input
            type="search"
            aria-label="Buscar paciente en seguimiento CRM"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar por nombre, cédula o teléfono…"
            className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white text-sm font-medium text-slate-900 outline-none focus:ring-2 focus:ring-teal-500"
          />
          <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer select-none px-2">
            <input
              type="checkbox"
              checked={ocultarContactados}
              onChange={(e) => setOcultarContactados(e.target.checked)}
              className="h-4 w-4 accent-teal-700 rounded"
            />
            <span>Ocultar ya contactados</span>
          </label>
        </div>

        {listaActiva.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/60 p-10 text-center space-y-1">
            <p className="text-sm font-black text-slate-800">Sin pacientes pendientes en esta bandeja</p>
            <p className="text-xs text-slate-500">
              Todos los pacientes de esta categoría están al día o coinciden con el filtro aplicado.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden">
            {listaActiva.map((item) => {
              const fechaContacto = contactados[item.id];
              const tieneTel = Boolean(formatearTelefonoWhatsAppEC(item.telefono));
              return (
                <div
                  key={item.id}
                  className="p-4 bg-white hover:bg-slate-50/70 transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <strong className="text-sm font-black text-slate-900">{item.nombre}</strong>
                      {item.cedula && (
                        <span className="text-xs font-mono text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md">
                          {item.cedula}
                        </span>
                      )}
                      {categoria === 'recall_anual' && (
                        <span className="px-2 py-0.5 rounded-full bg-teal-50 border border-teal-200 text-teal-800 text-[11px] font-bold">
                          Hace {item.mesesTranscurridos} meses ({item.ultimaFecha})
                        </span>
                      )}
                      {categoria === 'sin_compra' && (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold">
                          Examen hace {item.diasDesdeExamen} día(s)
                        </span>
                      )}
                      {categoria === 'adaptacion' && (
                        <span className="px-2 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-800 text-[11px] font-bold">
                          {item.tipoLente} • Entregado hace {item.diasDesdeEntrega}d
                        </span>
                      )}
                      {categoria === 'retiros_saldos' && (
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                            item.esListo
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                              : 'bg-amber-50 border-amber-200 text-amber-900'
                          }`}
                        >
                          {item.estado} {item.saldo > 0.01 ? `• Saldo $${item.saldo.toFixed(2)}` : '• Pagado'}
                        </span>
                      )}
                      {fechaContacto && (
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-bold">
                          ✓ Contactado ({fechaContacto})
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-slate-600 font-medium">
                      {item.rxResumen || item.detalle}
                      {item.telefono ? ` • Tel: ${item.telefono}` : ' • Sin teléfono registrado'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {categoria === 'recall_anual' && typeof onIniciarConsulta === 'function' && (
                      <button
                        type="button"
                        onClick={() => onIniciarConsulta(item.raw)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold"
                      >
                        <IconoClinica className="w-3.5 h-3.5 text-teal-700" />
                        <span>Nueva consulta</span>
                      </button>
                    )}

                    {(categoria === 'sin_compra' || categoria === 'retiros_saldos') &&
                      typeof onAbrirPedido === 'function' && (
                        <button
                          type="button"
                          onClick={() => onAbrirPedido(item.raw)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold"
                        >
                          <IconoPedidos className="w-3.5 h-3.5 text-teal-700" />
                          <span>{categoria === 'sin_compra' ? 'Cotizar / Vender' : 'Abrir pedido'}</span>
                        </button>
                      )}

                    <button
                      type="button"
                      disabled={!tieneTel}
                      onClick={() => abrirWhatsApp(item)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs font-bold shadow-xs transition-colors"
                    >
                      <IconoRecall className="w-3.5 h-3.5" />
                      <span>Enviar WhatsApp</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
