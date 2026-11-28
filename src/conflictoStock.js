// ---------------------------------------------------------------------------
// COMPARACION DE UN CONFLICTO DE STOCK
// ---------------------------------------------------------------------------
// Una venta rechazada por stock queda en conflicto. El mensaje del servidor
// trae el producto y las cantidades, pero el panel no lo desglosaba: no se
// sabia que producto faltaba ni cuanto hacia falta para poder reintentar.
//
// Modulo puro: recibe el payload del outbox y las filas del servidor, y
// devuelve filas listas para mostrar. Sin Supabase ni IndexedDB.
// ---------------------------------------------------------------------------

const texto = valor => (valor === null || valor === undefined ? '' : String(valor).trim());

const cantidadEntera = valor => {
  const numero = Math.trunc(Number(valor));
  return Number.isFinite(numero) && numero > 0 ? numero : 1;
};

/**
 * Nombre legible de un producto del inventario.
 *
 * @param {object|null} producto fila de public.inventario
 * @param {number|string} id
 * @returns {string}
 */
export const nombreProducto = (producto, id) => {
  const accesorio = texto(producto?.nombre_accesorio);
  if (accesorio) return accesorio;
  const marcaModelo = [texto(producto?.marca), texto(producto?.modelo)].filter(Boolean).join(' ');
  if (marcaModelo) return marcaModelo;
  const codigo = texto(producto?.codigo);
  if (codigo) return codigo;
  return id === null || id === undefined || id === '' ? 'Producto' : `Producto #${id}`;
};

/**
 * La venta que este equipo intento subir, tal como viaja en el outbox.
 *
 * @param {object} payload payload.p_payload de CREAR_VENTA o EDITAR_VENTA
 * @returns {{paciente: string, items: Array<{inventarioId: number|string, cantidad: number}>}|null}
 */
export const resumenVentaPendiente = payload => {
  const cuerpo = payload?.p_payload;
  if (!cuerpo || typeof cuerpo !== 'object') return null;

  const paciente = cuerpo.paciente && typeof cuerpo.paciente === 'object' ? cuerpo.paciente : {};
  const agrupados = new Map();
  for (const raw of (Array.isArray(cuerpo.items) ? cuerpo.items : [])) {
    if (!raw || typeof raw !== 'object') continue;
    const inventarioId = raw.inventario_id ?? raw.inventory_id ?? null;
    if (inventarioId === null || inventarioId === '') continue;
    const clave = String(inventarioId);
    const cantidad = cantidadEntera(raw.cantidad);
    const existente = agrupados.get(clave);
    if (existente) {
      existente.cantidad += cantidad;
    } else {
      agrupados.set(clave, { inventarioId, cantidad });
    }
  }
  const items = Array.from(agrupados.values());

  if (items.length === 0) return null;

  return {
    paciente: texto(paciente.nombre) || 'Paciente sin nombre',
    items
  };
};

/**
 * Filas "producto / necesita / disponible" para decidir si reintentar.
 *
 * En una EDICION el servidor ya tiene unidades de esa venta descontadas, y solo
 * exige la diferencia. Por eso `yaEnVenta` se resta: si la venta ya tenia 1 y
 * la nueva version pide 1, no hace falta stock adicional.
 *
 * @param {Array<{inventarioId: number|string, cantidad: number}>} items
 * @param {Array<object>} productos filas de public.inventario
 * @param {Array<object>} [yaEnVenta] filas de public.pedido_items
 * @returns {Array<{
 *   inventarioId: number|string, nombre: string, codigo: string,
 *   solicitado: number, yaEnServidor: number, adicional: number,
 *   disponible: number, faltante: number,
 *   estado: 'nuevo'|'sin-dato'|'alcanza'|'falta'
 * }>}
 */
export const compararStock = (items = [], productos = [], yaEnVenta = []) => {
  const porId = new Map(
    (Array.isArray(productos) ? productos : [])
      .filter(producto => producto && producto.id !== null && producto.id !== undefined)
      .map(producto => [String(producto.id), producto])
  );
  const previos = new Map();
  for (const fila of (Array.isArray(yaEnVenta) ? yaEnVenta : [])) {
    const idFila = fila ? (fila.inventario_id ?? fila.inventarioId) : undefined;
    if (idFila === undefined || idFila === null || idFila === '') continue;
    const clave = String(idFila);
    previos.set(clave, (previos.get(clave) || 0) + (Number(fila.cantidad) || 0));
  }

  const itemsAgrupados = new Map();
  for (const item of (Array.isArray(items) ? items : [])) {
    if (!item || item.inventarioId === null || item.inventarioId === undefined || item.inventarioId === '') continue;
    const clave = String(item.inventarioId);
    const cantidad = cantidadEntera(item.cantidad);
    const existente = itemsAgrupados.get(clave);
    if (existente) existente.cantidad += cantidad;
    else itemsAgrupados.set(clave, { inventarioId: item.inventarioId, cantidad });
  }

  return Array.from(itemsAgrupados.values()).map(item => {
    const id = item.inventarioId;
    const solicitado = cantidadEntera(item.cantidad);
    const yaEnServidor = previos.get(String(id)) || 0;
    const adicional = Math.max(0, solicitado - yaEnServidor);
    const producto = porId.get(String(id)) || null;
    const disponible = producto ? Math.max(0, Math.trunc(Number(producto.stock)) || 0) : 0;
    const esNuevo = Number(id) < 0;

    let estado;
    if (esNuevo) estado = 'nuevo';
    else if (!producto) estado = 'sin-dato';
    else if (disponible >= adicional) estado = 'alcanza';
    else estado = 'falta';

    return {
      inventarioId: id,
      nombre: nombreProducto(producto, id),
      codigo: texto(producto?.codigo),
      solicitado,
      yaEnServidor,
      adicional,
      disponible,
      faltante: estado === 'falta' ? adicional - disponible : 0,
      estado
    };
  });
};
