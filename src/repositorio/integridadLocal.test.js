import 'fake-indexeddb/auto';
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { localDb, resetLocalDatabase } from '../localDb.js';
import {
  cacheServerHistorialImpl,
  aplicarFilaHistorialImpl,
  obtenerSnapshotLocal,
  versionVentaDesdeFila
} from './lectura.js';
import { guardarVentaLocalImpl } from './ventas.js';
import { guardarConsultaLocalImpl } from './consultas.js';
import { findPatient } from './base.js';

const limpiarBase = async () => {
  await resetLocalDatabase();
};

test('obtenerSnapshotLocal no duplica consultas presentes en consultations y cache', async () => {
  await limpiarBase();

  await cacheServerHistorialImpl([
    {
      id: '11111111-1111-4111-8111-111111111111',
      paciente_id: '22222222-2222-4222-8222-222222222222',
      cedula: '1712345678',
      nombre: 'ANA TORRES',
      fecha: '2026-10-10 09:30',
      esfera_od: '-1.25',
      pedido_id: '33333333-3333-4333-8333-333333333333',
      venta: '120',
      abono: '40',
      estado: 'En laboratorio'
    }
  ]);

  const snap = await obtenerSnapshotLocal();
  assert.equal(snap.historial.length, 1, 'la consulta sincronizada debe salir una sola vez');
  assert.equal(snap.historial[0].id, '11111111-1111-4111-8111-111111111111');
  assert.ok(!String(snap.historial[0].id).startsWith('remote:'));
});

test('obtenerSnapshotLocal limpia el prefijo remote: si una consulta solo vive en cache', async () => {
  await limpiarBase();

  await localDb.cache.put({
    id: 'remote:44444444-4444-4444-8444-444444444444',
    kind: 'historial',
    cedula: '0911111111',
    nombre: 'LUIS VERA',
    fecha: '2026-10-11 11:00',
    venta: '0',
    pedido_id: ''
  });

  const snap = await obtenerSnapshotLocal();
  assert.equal(snap.historial.length, 1);
  assert.equal(snap.historial[0].id, '44444444-4444-4444-8444-444444444444');
});

test('aplicarFilaHistorialImpl conserva el combo promocional ante un eco de Realtime sin cambio de precio', async () => {
  await limpiarBase();

  const saleId = '55555555-5555-4555-8555-555555555555';
  const consultationId = '66666666-6666-4666-8666-666666666666';
  const patientId = '77777777-7777-4777-8777-777777777777';

  await localDb.sales.put({
    id: saleId,
    patientId,
    consultationId,
    venta: '40',
    abono: '20',
    combo_id: '7',
    combo_nombre: 'Armazón + Antirreflejo',
    combo_precio: 40,
    syncStatus: 'synced'
  });

  await aplicarFilaHistorialImpl({
    id: consultationId,
    paciente_id: patientId,
    cedula: '1712345678',
    nombre: 'ANA TORRES',
    fecha: '2026-10-12 10:00',
    pedido_id: saleId,
    venta: '40',
    abono: '20',
    estado: 'En laboratorio'
  });

  const guardada = await localDb.sales.get(saleId);
  assert.equal(guardada.combo_id, '7');
  assert.equal(guardada.combo_nombre, 'Armazón + Antirreflejo');
  assert.equal(guardada.combo_precio, 40);

  // Si otro equipo cambio el precio de la venta en el servidor, gana el servidor
  await aplicarFilaHistorialImpl({
    id: consultationId,
    paciente_id: patientId,
    cedula: '1712345678',
    nombre: 'ANA TORRES',
    fecha: '2026-10-12 10:00',
    pedido_id: saleId,
    venta: '65',
    abono: '20',
    estado: 'En laboratorio'
  });

  const editadaRemota = await localDb.sales.get(saleId);
  assert.equal(editadaRemota.combo_id, undefined);
});

test('versionVentaDesdeFila no inventa 0 y EDITAR_VENTA envia baseVersion null si se desconoce', async () => {
  await limpiarBase();

  assert.equal(versionVentaDesdeFila({ pedido_id: 'v1', venta: '80' }), null);
  assert.equal(versionVentaDesdeFila({ pedido_id: 'v1', sync_version_venta: 4 }), 4);

  const saleId = '88888888-8888-4888-8888-888888888888';
  const consultationId = '99999999-9999-4999-8999-999999999999';
  const patientId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

  await localDb.inventory.put({
    id: 10,
    codigo: 'ARM-10',
    categoria: 'Armazon',
    precio: '50',
    stock: 5,
    syncStatus: 'synced'
  });

  await cacheServerHistorialImpl([
    {
      id: consultationId,
      paciente_id: patientId,
      cedula: '1712345678',
      nombre: 'ANA TORRES',
      fecha: '2026-10-12 10:00',
      pedido_id: saleId,
      venta: '80',
      abono: '0',
      codigo_armazon: 'ARM-10',
      estado: 'En laboratorio'
    }
  ]);

  const descargada = await localDb.sales.get(saleId);
  assert.equal(descargada.version, null, 'sin sync_version_venta no debe fabricar version 0');

  const { operationId } = await guardarVentaLocalImpl({
    patient: { id: patientId, cedula: '1712345678', nombre: 'ANA TORRES' },
    consultationId,
    sale: { id: saleId, pedido_id: saleId, venta: '90', codigo_armazon: 'ARM-10', estado: 'En laboratorio' }
  });

  const opSinVersion = await localDb.outbox.get(operationId);
  assert.equal(opSinVersion.type, 'EDITAR_VENTA');
  assert.equal(opSinVersion.baseVersion, null, 'con version desconocida debe viajar null para evitar falso 40001');

  // Si el servidor ya devolvio una version conocida (p. ej. 3), EDITAR_VENTA la respeta
  await localDb.sales.update(saleId, { version: 3, syncStatus: 'synced' });
  const segunda = await guardarVentaLocalImpl({
    patient: { id: patientId, cedula: '1712345678', nombre: 'ANA TORRES' },
    consultationId,
    sale: { id: saleId, pedido_id: saleId, venta: '95', codigo_armazon: 'ARM-10', estado: 'En laboratorio' }
  });
  const opConVersion = await localDb.outbox.get(segunda.operationId);
  assert.equal(opConVersion.baseVersion, 3);
});

test('guardarConsultaLocalImpl limpia remote: del id y findPatient usa el indice de cedula', async () => {
  await limpiarBase();

  const { consultationId, patientId, operationId } = await guardarConsultaLocalImpl({
    patient: { cedula: ' 1712345678 ', nombre: 'CARLOS RUIZ' },
    consultation: {
      id: 'remote:bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      fecha: '2026-10-13 15:20',
      esfera_od: '-0.75'
    }
  });

  assert.equal(consultationId, 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
  const op = await localDb.outbox.get(operationId);
  assert.equal(op.entityId, 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
  assert.equal(op.payload.p_consulta_id, 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');

  const encontrado = await findPatient(null, '1712345678');
  assert.equal(encontrado?.id, patientId);
});

after(() => {
  localDb.close();
});
