// ---------------------------------------------------------------------------
// STOCK ACTUAL EN EL SERVIDOR PARA UN CONFLICTO DE VENTA
// ---------------------------------------------------------------------------
// Solo lecturas: la tabla inventario y pedido_items son de lectura para los
// usuarios autenticados. Sirven para saber, antes de reintentar, si el stock
// que falta ya volvio a estar disponible.
// ---------------------------------------------------------------------------
import { supabase } from '../supabaseClient.js';

/**
 * Productos del inventario del servidor por id.
 *
 * @param {Array<number|string>} ids
 * @returns {Promise<Array<object>>}
 */
export const cargarProductosServidor = async ids => {
  const limpios = [...new Set(
    (Array.isArray(ids) ? ids : [])
      .map(Number)
      .filter(id => Number.isFinite(id) && id > 0)
  )];
  if (limpios.length === 0) return [];

  const { data, error } = await supabase
    .from('inventario')
    .select('id, codigo, marca, modelo, nombre_accesorio, stock')
    .in('id', limpios);

  if (error) throw error;
  return Array.isArray(data) ? data : [];
};

/**
 * Unidades que la venta ya tiene descontadas en el servidor.
 *
 * @param {string} ventaId
 * @returns {Promise<Array<{inventario_id: number, cantidad: number}>>}
 */
export const cargarItemsVentaServidor = async ventaId => {
  if (!ventaId) return [];

  const { data, error } = await supabase
    .from('pedido_items')
    .select('inventario_id, cantidad')
    .eq('pedido_id', ventaId);

  if (error) throw error;
  return Array.isArray(data) ? data : [];
};

/**
 * Datos completos para comparar un conflicto de stock.
 * En una venta nueva no hay items previos en el servidor. En una edicion si,
 * y solo cuenta la diferencia.
 *
 * @param {{ventaId: string, inventarioIds: Array<number|string>, esEdicion?: boolean}} args
 * @returns {Promise<{productos: Array<object>, yaEnVenta: Array<object>}>}
 */
export const cargarStockParaConflicto = async ({ ventaId, inventarioIds = [], esEdicion = false } = {}) => {
  const [productos, yaEnVenta] = await Promise.all([
    cargarProductosServidor(inventarioIds),
    esEdicion ? cargarItemsVentaServidor(ventaId) : Promise.resolve([])
  ]);
  return { productos, yaEnVenta };
};
