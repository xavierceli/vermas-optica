import { useState, useEffect, useMemo } from 'react';
import { localDb, createUuid, nowIso } from './localDb';
import { hoyISO } from './fichaClinica';
import { safeString, safeNum } from './utilidades';
import { mostrarAviso } from './avisos';
import { registrarMovimientoCajaRemoto } from './servicios/sincronizacionBloque1';
import { neutralizarFormula } from './escape';
import { IconoDescargar, IconoMas, IconoBorrar, IconoCaja, IconoBuscar } from './componentes/Iconos.jsx';

const KEY_CACHE_PAGOS_SERVICIOS = 'pagos_servicios_vermas_v1';

const PROVEEDORES_SUGERIDOS = [
  'Empresa Eléctrica Quito (EEQ)',
  'EPMAPS (Agua Potable)',
  'CNT / Internet Fibra',
  'Claro / Tuenti Empresarial',
  'Arriendo Local',
  'Alícuota / Administración',
  'Servicio de Limpieza / Mantenimiento',
  'Contador / Honorarios',
];

export default function PagoServicios({
  usuarioCorreo = '',
  confirmar,
  onIrACaja,
  abrirModalInicial = false,
}) {
  const [pagos, setPagos] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [modalAbierto, setModalAbierto] = useState(Boolean(abrirModalInicial));
  const [guardando, setGuardando] = useState(false);
  const [busqueda, setBusqueda] = useState('');
  const [filtroMetodo, setFiltroMetodo] = useState('todos');

  const [proveedor, setProveedor] = useState('');
  const [concepto, setConcepto] = useState('');
  const [referencia, setReferencia] = useState('');
  const [monto, setMonto] = useState('');
  const [metodo, setMetodo] = useState('Efectivo');
  const [fechaPago, setFechaPago] = useState(hoyISO());

  useEffect(() => {
    let activo = true;
    localDb.meta
      .get(KEY_CACHE_PAGOS_SERVICIOS)
      .then((row) => {
        if (!activo) return;
        if (Array.isArray(row?.value)) setPagos(row.value);
      })
      .catch(() => {})
      .finally(() => {
        if (activo) setCargando(false);
      });
    return () => {
      activo = false;
    };
  }, []);

  const persistirPagos = async (lista) => {
    setPagos(lista);
    await localDb.meta.put({
      key: KEY_CACHE_PAGOS_SERVICIOS,
      value: lista,
      updatedAt: nowIso(),
    });
  };

  const registrarPagoServicio = async (e) => {
    e.preventDefault();
    const prov = safeString(proveedor).trim();
    const conc = safeString(concepto).trim();
    const valor = safeNum(monto);

    if (!prov) return mostrarAviso('Escribe o selecciona el proveedor del servicio.', 'warning');
    if (!conc) return mostrarAviso('Escribe el concepto del pago.', 'warning');
    if (valor <= 0) return mostrarAviso('El monto debe ser mayor a $0.00.', 'warning');

    setGuardando(true);
    try {
      const refLimpia = safeString(referencia).trim();
      const conceptoCaja = `Pago servicio: ${prov} — ${conc}${refLimpia ? ` (Ref: ${refLimpia})` : ''}`;
      let descontadoDeCaja = false;

      if (metodo === 'Efectivo') {
        const filaTurno = await localDb.meta.get('caja_turno_actual').catch(() => null);
        const turnoActual = filaTurno?.value || null;
        if (turnoActual) {
          const movLocal = {
            id: createUuid(),
            tipo: 'SALIDA',
            monto: Number(valor.toFixed(2)),
            motivo: conceptoCaja,
            hora: new Date().toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit' }),
            fecha: fechaPago || hoyISO(),
          };
          await localDb.meta.put({
            key: 'caja_turno_actual',
            value: {
              ...turnoActual,
              movimientos: [movLocal, ...(turnoActual.movimientos || [])],
            },
            updatedAt: nowIso(),
          });
          descontadoDeCaja = true;
        }

        if (navigator.onLine) {
          try {
            const resMov = await registrarMovimientoCajaRemoto({
              jornadaId: turnoActual?.remoteId || null,
              tipo: 'retiro',
              metodoPago: 'efectivo',
              concepto: conceptoCaja,
              monto: Number(valor.toFixed(2)),
              referencia: refLimpia || null,
              registradoPor: safeString(usuarioCorreo).trim() || null,
            });
            if (resMov) descontadoDeCaja = true;
          } catch {
            // Si no hay sesión o no hay turno remoto abierto, se preserva el respaldo local
          }
        }
      }

      const nuevoRegistro = {
        id: createUuid(),
        proveedor: prov,
        concepto: conc,
        referencia: refLimpia,
        monto: Number(valor.toFixed(2)),
        metodo,
        fecha: fechaPago || hoyISO(),
        registro: safeString(usuarioCorreo).trim() || 'Administrador',
        descontado_caja: descontadoDeCaja,
        creado_en: nowIso(),
      };

      const actualizados = [nuevoRegistro, ...pagos];
      await persistirPagos(actualizados);

      setProveedor('');
      setConcepto('');
      setReferencia('');
      setMonto('');
      setMetodo('Efectivo');
      setFechaPago(hoyISO());
      setModalAbierto(false);
      mostrarAviso('Pago a servicio registrado.', 'success');
    } catch (err) {
      mostrarAviso('No se pudo registrar el pago: ' + (err?.message || 'Error'), 'error');
    } finally {
      setGuardando(false);
    }
  };

  const eliminarRegistro = async (item) => {
    const ok =
      typeof confirmar === 'function'
        ? await confirmar(`¿Eliminar el registro de pago a "${item.proveedor}" por $${safeNum(item.monto).toFixed(2)}?`)
        : true;
    if (!ok) return;
    await persistirPagos(pagos.filter((p) => p.id !== item.id));
    mostrarAviso('Registro eliminado.', 'success');
  };

  const pagosFiltrados = useMemo(() => {
    const q = safeString(busqueda).trim().toLowerCase();
    return pagos.filter((p) => {
      if (filtroMetodo !== 'todos' && safeString(p.metodo).toLowerCase() !== filtroMetodo) {
        return false;
      }
      if (!q) return true;
      return (
        safeString(p.proveedor).toLowerCase().includes(q) ||
        safeString(p.concepto).toLowerCase().includes(q) ||
        safeString(p.referencia).toLowerCase().includes(q)
      );
    });
  }, [pagos, busqueda, filtroMetodo]);

  const totalMesActual = useMemo(() => {
    const prefijoMes = hoyISO().slice(0, 7);
    return pagos
      .filter((p) => safeString(p.fecha).startsWith(prefijoMes))
      .reduce((acc, p) => acc + safeNum(p.monto), 0);
  }, [pagos]);

  const exportarCSV = () => {
    const encabezados = ['Proveedor', 'Concepto', 'Referencia', 'Monto', 'Metodo', 'Fecha', 'Registro'];
    const escapar = (val) => `"${neutralizarFormula(safeString(val)).replace(/"/g, '""')}"`;
    const filas = pagosFiltrados.map((p) =>
      [
        p.proveedor,
        p.concepto,
        p.referencia || '',
        safeNum(p.monto).toFixed(2),
        p.metodo,
        p.fecha,
        p.registro,
      ]
        .map(escapar)
        .join(',')
    );
    const csv = '\uFEFF' + [encabezados.join(','), ...filas].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pagos-servicios-vermas-${hoyISO()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Encabezado estilo Clarya */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200/90 p-5 sm:p-6 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <span className="text-[11px] font-black uppercase tracking-widest text-teal-700 block mb-0.5">
            Finanzas y Egresos
          </span>
          <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
            Pago de Servicios y Proveedores
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 font-medium mt-0.5">
            {pagos.length === 1 ? '1 pago registrado' : `${pagos.length} pagos registrados`} · Total este mes:{' '}
            <strong className="text-slate-900 tabular-nums">${totalMesActual.toFixed(2)}</strong>
          </p>
        </div>

        <div className="flex flex-wrap gap-2 w-full sm:w-auto">
          {typeof onIrACaja === 'function' && (
            <button
              type="button"
              onClick={onIrACaja}
              className="px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs sm:text-sm font-bold shadow-2xs inline-flex items-center gap-1.5"
            >
              <IconoCaja className="w-4 h-4 text-teal-700" />
              <span>Ver Caja diaria</span>
            </button>
          )}
          <button
            type="button"
            onClick={exportarCSV}
            disabled={pagosFiltrados.length === 0}
            className="px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs sm:text-sm font-bold shadow-2xs disabled:opacity-50 inline-flex items-center gap-1.5"
          >
            <IconoDescargar className="w-4 h-4" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={() => setModalAbierto(true)}
            className="px-4 sm:px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-bold shadow-sm inline-flex items-center gap-1.5 transition-colors"
          >
            <IconoMas className="w-4 h-4" />
            <span>Registrar pago</span>
          </button>
        </div>
      </div>

      {/* Filtros */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200/90 p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <IconoBuscar className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            aria-label="Buscar pago de servicio por proveedor, concepto o referencia"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar por proveedor, concepto o número de factura..."
            className="w-full pl-10 pr-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50/80 focus:bg-white text-sm text-slate-900 outline-none focus:ring-2 focus:ring-teal-500 placeholder:text-slate-400"
          />
        </div>
        <select
          aria-label="Filtrar pagos por método"
          value={filtroMetodo}
          onChange={(e) => setFiltroMetodo(e.target.value)}
          className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm font-bold text-slate-700"
        >
          <option value="todos">Todos los métodos</option>
          <option value="efectivo">Efectivo</option>
          <option value="transferencia">Transferencia</option>
          <option value="tarjeta">Tarjeta</option>
        </select>
      </div>

      {/* Tabla de pagos */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
        {cargando ? (
          <p className="text-sm text-slate-500 py-8 text-center">Cargando pagos de servicios…</p>
        ) : pagosFiltrados.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-sm font-bold text-slate-700">Aún no hay pagos de servicios registrados.</p>
            <p className="text-xs text-slate-500">
              Registra luz, agua, internet, arriendo o mantenimiento. Si pagas en efectivo, se descuenta automáticamente de la caja abierta.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Proveedor</th>
                  <th className="py-3 px-4">Concepto</th>
                  <th className="py-3 px-4">Referencia</th>
                  <th className="py-3 px-4 text-right">Monto</th>
                  <th className="py-3 px-4">Método</th>
                  <th className="py-3 px-4">Fecha</th>
                  <th className="py-3 px-4">Registró</th>
                  <th className="py-3 px-4 text-right">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pagosFiltrados.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-bold text-slate-900">{p.proveedor}</td>
                    <td className="py-3 px-4 text-slate-700">{p.concepto}</td>
                    <td className="py-3 px-4 text-slate-500 font-mono text-xs">{p.referencia || '—'}</td>
                    <td className="py-3 px-4 text-right font-black tabular-nums text-slate-900">
                      ${safeNum(p.monto).toFixed(2)}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                          p.metodo === 'Efectivo'
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : 'bg-indigo-50 text-indigo-800 border-indigo-200'
                        }`}
                      >
                        {p.metodo}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-600 tabular-nums">{p.fecha}</td>
                    <td className="py-3 px-4 text-slate-500 text-xs">{p.registro}</td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => eliminarRegistro(p)}
                        aria-label={`Eliminar pago a ${p.proveedor}`}
                        className="p-1.5 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 inline-flex items-center justify-center"
                      >
                        <IconoBorrar className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal Registrar pago de servicio */}
      {modalAbierto && (
        <div
          className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center z-50 p-4"
          onClick={(e) => e.target === e.currentTarget && setModalAbierto(false)}
        >
          <form
            onSubmit={registrarPagoServicio}
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md p-6 space-y-4"
          >
            <div>
              <h3 className="font-black text-slate-900 text-lg">Registrar pago de servicio</h3>
              <p className="text-xs text-slate-500">
                Registra un gasto operativo del local o servicio básico.
              </p>
            </div>

            <div>
              <label htmlFor="ps-proveedor" className="block text-xs font-bold text-slate-700 mb-1">
                Proveedor *
              </label>
              <input
                id="ps-proveedor"
                list="lista-proveedores-servicios"
                type="text"
                value={proveedor}
                onChange={(e) => setProveedor(e.target.value)}
                placeholder="Ej. EPMAPS, EEQ, CNT, Arriendo..."
                className="w-full p-2.5 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white text-sm font-semibold text-slate-900"
                required
              />
              <datalist id="lista-proveedores-servicios">
                {PROVEEDORES_SUGERIDOS.map((item) => (
                  <option key={item} value={item} />
                ))}
              </datalist>
            </div>

            <div>
              <label htmlFor="ps-concepto" className="block text-xs font-bold text-slate-700 mb-1">
                Concepto *
              </label>
              <input
                id="ps-concepto"
                type="text"
                value={concepto}
                onChange={(e) => setConcepto(e.target.value)}
                placeholder="Ej. Energía eléctrica — diciembre"
                className="w-full p-2.5 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white text-sm text-slate-900"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="ps-referencia" className="block text-xs font-bold text-slate-700 mb-1">
                  Referencia (opcional)
                </label>
                <input
                  id="ps-referencia"
                  type="text"
                  value={referencia}
                  onChange={(e) => setReferencia(e.target.value)}
                  placeholder="Factura / Mes"
                  className="w-full p-2.5 rounded-xl border border-slate-300 bg-slate-50 text-sm text-slate-900"
                />
              </div>
              <div>
                <label htmlFor="ps-monto" className="block text-xs font-bold text-slate-700 mb-1">
                  Monto ($) *
                </label>
                <input
                  id="ps-monto"
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={monto}
                  onChange={(e) => setMonto(e.target.value)}
                  placeholder="0.00"
                  className="w-full p-2.5 rounded-xl border border-slate-300 bg-slate-50 text-sm font-black text-slate-900"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="ps-metodo" className="block text-xs font-bold text-slate-700 mb-1">
                  Método de pago
                </label>
                <select
                  id="ps-metodo"
                  value={metodo}
                  onChange={(e) => setMetodo(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-slate-300 bg-slate-50 text-sm font-semibold text-slate-900"
                >
                  <option value="Efectivo">Efectivo</option>
                  <option value="Transferencia">Transferencia</option>
                  <option value="Tarjeta">Tarjeta</option>
                </select>
              </div>
              <div>
                <label htmlFor="ps-fecha" className="block text-xs font-bold text-slate-700 mb-1">
                  Fecha
                </label>
                <input
                  id="ps-fecha"
                  type="date"
                  value={fechaPago}
                  onChange={(e) => setFechaPago(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-slate-300 bg-slate-50 text-sm text-slate-900"
                />
              </div>
            </div>

            {metodo === 'Efectivo' && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2.5 text-xs font-semibold text-amber-900">
                Se registrará también como salida en la caja abierta de esta sucursal.
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalAbierto(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={guardando}
                className="px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold disabled:opacity-50"
              >
                {guardando ? 'Guardando…' : 'Registrar pago'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}