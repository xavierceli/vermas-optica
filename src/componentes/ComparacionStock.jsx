// ---------------------------------------------------------------------------
// COMPARACION DE UN CONFLICTO DE STOCK
// ---------------------------------------------------------------------------
// Presentacion pura: recibe la venta pendiente del outbox y el resultado de
// consultar el inventario del servidor. El panel decide cuando traer esos
// datos para no lanzar consultas al abrir la lista.
import { compararStock } from '../conflictoStock.js';

const ESTADO = {
  nuevo: { texto: 'Producto nuevo', cls: 'text-gray-600' },
  'sin-dato': { texto: 'No está en el servidor', cls: 'text-red-700' },
  alcanza: { texto: 'Alcanza', cls: 'text-green-700' },
  falta: { texto: 'Falta stock', cls: 'text-amber-800 font-bold' }
};

const necesita = fila => {
  if (fila.estado === 'nuevo' || fila.estado === 'sin-dato') return '—';
  return fila.adicional > 0 ? String(fila.adicional) : '—';
};

const disponible = fila => (
  fila.estado === 'nuevo' || fila.estado === 'sin-dato' ? '—' : String(fila.disponible)
);

export default function ComparacionStock({
  venta = null,
  resultado = null,
  cargando = false,
  error = '',
  onCargar = null
}) {
  if (!venta) return null;

  const filas = resultado ? compararStock(venta.items, resultado.productos, resultado.yaEnVenta) : [];
  const faltantes = filas.filter(fila => fila.estado === 'falta');

  let resumen = '';
  if (filas.length > 0) {
    if (faltantes.length > 0) {
      resumen = `Falta stock de ${faltantes.length} ${faltantes.length === 1 ? 'producto' : 'productos'}.`;
    } else if (filas.some(fila => fila.estado === 'alcanza')) {
      resumen = 'Hay stock suficiente en el servidor para volver a intentar.';
    }
  }

  return (
    <section
      className="mt-3 border-t border-gray-200 pt-3"
      aria-label="Comparación de stock con el servidor"
    >
      <h4 className="text-xs font-black text-gray-700 uppercase tracking-wide">
        Venta pendiente
      </h4>
      <p className="text-[11px] text-gray-500 mb-2">
        {venta.paciente} · {venta.items.length} {venta.items.length === 1 ? 'producto' : 'productos'}.
        Así se ve el stock antes de reintentar.
      </p>

      {resultado ? (
        <div>
          {resumen && (
            <p className={`text-xs font-semibold mb-1 ${faltantes.length > 0 ? 'text-amber-800' : 'text-green-700'}`}>
              {resumen}
            </p>
          )}
          <div className="overflow-x-auto">
            <table className="w-full text-[11px] border-collapse">
              <thead>
                <tr className="text-gray-600">
                  <th scope="col" className="text-left font-bold py-1 pr-2">Producto</th>
                  <th scope="col" className="text-left font-bold py-1 pr-2">Necesita</th>
                  <th scope="col" className="text-left font-bold py-1 pr-2">Disponible</th>
                  <th scope="col" className="text-left font-bold py-1">Resultado</th>
                </tr>
              </thead>
              <tbody>
                {filas.map(fila => (
                  <tr
                    key={String(fila.inventarioId)}
                    data-testid={`stock-${fila.inventarioId}`}
                    className={fila.estado === 'falta' ? 'bg-amber-50' : ''}
                  >
                    <th scope="row" className="text-left font-medium text-gray-800 py-1 pr-2 align-top break-words">
                      {fila.nombre}
                      {fila.codigo && (
                        <span className="block font-normal text-gray-500">{fila.codigo}</span>
                      )}
                      {fila.yaEnServidor > 0 && (
                        <span className="block font-normal text-gray-500">
                          Ya tenía {fila.yaEnServidor} en el servidor; ahora pide {fila.solicitado}.
                        </span>
                      )}
                    </th>
                    <td className="py-1 pr-2 align-top text-gray-800">{necesita(fila)}</td>
                    <td className="py-1 pr-2 align-top text-gray-800">{disponible(fila)}</td>
                    <td className={`py-1 align-top ${ESTADO[fila.estado].cls}`}>
                      {ESTADO[fila.estado].texto}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div>
          {cargando ? (
            <p className="text-xs text-gray-500">Consultando el inventario del servidor…</p>
          ) : (
            <button
              type="button"
              onClick={typeof onCargar === 'function' ? onCargar : undefined}
              disabled={typeof onCargar !== 'function'}
              className="text-xs font-bold px-3 py-1.5 rounded-lg bg-teal-50 text-teal-800 border border-teal-200 hover:bg-teal-100 disabled:opacity-50 transition-colors"
              title="Ver el stock actual de estos productos en el servidor"
            >
              🔍 Ver stock actual del servidor
            </button>
          )}
          {error && (
            <p role="alert" className="text-xs text-red-700 mt-1">{error}</p>
          )}
        </div>
      )}

      <p className="text-[10px] text-gray-500 mt-2">
        Si ingresa el stock que falta, «Reintentar» sube la venta junto con su evaluación clínica.
        «Descartar» no borra la venta de este equipo, pero no llegará al servidor.
      </p>
    </section>
  );
}
