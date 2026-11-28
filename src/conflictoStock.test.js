import test from 'node:test';
import assert from 'node:assert/strict';
import { compararStock, nombreProducto, resumenVentaPendiente } from './conflictoStock.js';

test('extrae el paciente y los productos de una venta pendiente', () => {
  const venta = resumenVentaPendiente({
    p_payload: {
      paciente: { nombre: 'Ana Torres' },
      items: [
        { inventario_id: 7, cantidad: 1 },
        { inventario_id: 9, cantidad: 2 }
      ]
    }
  });

  assert.deepEqual(venta, {
    paciente: 'Ana Torres',
    items: [
      { inventarioId: 7, cantidad: 1 },
      { inventarioId: 9, cantidad: 2 }
    ]
  });
});

test('sin productos no hay comparacion de stock que mostrar', () => {
  assert.equal(resumenVentaPendiente(null), null);
  assert.equal(resumenVentaPendiente({ p_payload: {} }), null);
  assert.equal(resumenVentaPendiente({ p_payload: { items: [] } }), null);
  assert.equal(resumenVentaPendiente({ p_payload: { items: [{ codigo: 'A1', cantidad: 1 }] } }), null);
});

test('marca falta de stock cuando el servidor no alcanza', () => {
  const [fila] = compararStock(
    [{ inventarioId: 7, cantidad: 1 }],
    [{ id: 7, codigo: 'ARM-01', marca: 'Ray', modelo: 'Verde', stock: 0 }]
  );

  assert.equal(fila.nombre, 'Ray Verde');
  assert.equal(fila.solicitado, 1);
  assert.equal(fila.adicional, 1);
  assert.equal(fila.disponible, 0);
  assert.equal(fila.faltante, 1);
  assert.equal(fila.estado, 'falta');
});

test('alcanza cuando el stock del servidor cubre lo pedido', () => {
  const [fila] = compararStock(
    [{ inventarioId: 7, cantidad: 2 }],
    [{ id: 7, stock: 2 }]
  );

  assert.equal(fila.estado, 'alcanza');
  assert.equal(fila.faltante, 0);
});

test('en una edicion solo cuenta la diferencia con lo que ya tiene la venta', () => {
  const [fila] = compararStock(
    [{ inventarioId: 7, cantidad: 2 }],
    [{ id: 7, stock: 0 }],
    [{ inventario_id: 7, cantidad: 1 }]
  );

  assert.equal(fila.solicitado, 2);
  assert.equal(fila.yaEnServidor, 1);
  assert.equal(fila.adicional, 1);
  assert.equal(fila.estado, 'falta');

  const [sinCambios] = compararStock(
    [{ inventarioId: 7, cantidad: 1 }],
    [{ id: 7, stock: 0 }],
    [{ inventario_id: 7, cantidad: 1 }]
  );
  assert.equal(sinCambios.adicional, 0);
  assert.equal(sinCambios.estado, 'alcanza');
});

test('un producto creado sin conexion no se marca como falta de stock', () => {
  const [fila] = compararStock([{ inventarioId: -3, cantidad: 1 }], []);
  assert.equal(fila.estado, 'nuevo');
  assert.equal(fila.faltante, 0);
  assert.equal(fila.nombre, 'Producto #-3');
});

test('un producto que no aparece en el servidor se avisa sin inventar stock', () => {
  const [fila] = compararStock([{ inventarioId: 99, cantidad: 1 }], []);
  assert.equal(fila.estado, 'sin-dato');
  assert.equal(fila.disponible, 0);
});

test('el nombre del producto prioriza accesorio, luego marca y modelo, luego codigo', () => {
  assert.equal(nombreProducto({ nombre_accesorio: 'Estuche' }, 1), 'Estuche');
  assert.equal(nombreProducto({ marca: 'Ray', modelo: 'Verde', codigo: 'A1' }, 1), 'Ray Verde');
  assert.equal(nombreProducto({ codigo: 'A1' }, 1), 'A1');
  assert.equal(nombreProducto(null, 5), 'Producto #5');
});

test('agrupa items repetidos del mismo producto en el payload y en pedido_items previos', () => {
  const venta = resumenVentaPendiente({
    p_payload: {
      paciente: { nombre: 'Ana Torres' },
      items: [
        { inventario_id: 7, cantidad: 1 },
        { inventario_id: 7, cantidad: 2 }
      ]
    }
  });
  assert.deepEqual(venta.items, [{ inventarioId: 7, cantidad: 3 }]);

  const filas = compararStock(
    [{ inventarioId: 7, cantidad: 2 }, { inventarioId: 7, cantidad: 1 }],
    [{ id: 7, codigo: 'ARM-01', stock: 1 }],
    [{ inventario_id: 7, cantidad: 1 }, { inventario_id: 7, cantidad: 1 }]
  );
  assert.equal(filas.length, 1, 'no debe generar filas duplicadas para la misma clave React');
  assert.equal(filas[0].solicitado, 3);
  assert.equal(filas[0].yaEnServidor, 2);
  assert.equal(filas[0].adicional, 1);
  assert.equal(filas[0].estado, 'alcanza');
});
