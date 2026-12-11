import test from 'node:test';
import assert from 'node:assert/strict';
import { clasificarSeguimientoPacientes, formatearTelefonoWhatsAppEC } from './recallOptico.js';

test('normaliza telefonos celulares de Ecuador a formato WhatsApp 593', () => {
  assert.equal(formatearTelefonoWhatsAppEC('0991234567'), '593991234567');
  assert.equal(formatearTelefonoWhatsAppEC('+593 98 765 4321'), '593987654321');
  assert.equal(formatearTelefonoWhatsAppEC('991122334'), '593991122334');
  assert.equal(formatearTelefonoWhatsAppEC(''), '');
});

test('clasifica control anual, recetas sin compra, adaptacion post-entrega y listos para retiro', () => {
  const hoy = '2026-12-10';
  const crm = clasificarSeguimientoPacientes({
    hoy,
    historial: [
      {
        id: 'c-anual',
        cedula: '1710000001',
        nombre: 'ANA ANUAL',
        telefono: '0991111111',
        fecha: '2025-11-15 10:00',
        esfera_od: '-2.00',
        esfera_oi: '-1.75'
      },
      {
        id: 'c-sin-compra',
        cedula: '1710000002',
        nombre: 'LUIS OPORTUNIDAD',
        telefono: '0992222222',
        fecha: '2026-12-05 11:00',
        esfera_od: '-1.50',
        cilindro_od: '-0.50'
      },
      {
        id: 'c-con-compra',
        cedula: '1710000003',
        nombre: 'CARLA COMPRADORA',
        telefono: '0993333333',
        fecha: '2026-11-28 09:00',
        esfera_od: '-3.25',
        adicion_od: '2.00'
      }
    ],
    pedidos: [
      {
        pedido_id: 'ped-entregado',
        cedula: '1710000003',
        nombre: 'CARLA COMPRADORA',
        telefono: '0993333333',
        fecha_venta: '2026-11-28',
        tipo_lente: 'Progresivo',
        esfera_od: '-3.25',
        venta: '180',
        abono: '180',
        estado: 'Entregado'
      },
      {
        pedido_id: 'ped-listo',
        cedula: '1710000004',
        nombre: 'MARCO RETIRO',
        telefono: '0994444444',
        fecha_venta: '2026-12-08',
        tipo_lente: 'Monofocal',
        codigo_armazon: 'RB-10',
        venta: '120',
        abono: '70',
        estado: 'Listo para entrega'
      }
    ]
  });

  assert.equal(crm.recallAnual.length, 1);
  assert.equal(crm.recallAnual[0].nombre, 'ANA ANUAL');
  assert.match(crm.recallAnual[0].mensajeWhatsApp, /control optométrico anual/i);

  assert.equal(crm.recetasSinCompra.length, 1);
  assert.equal(crm.recetasSinCompra[0].nombre, 'LUIS OPORTUNIDAD');

  assert.equal(crm.adaptacionPostEntrega.length, 1);
  assert.equal(crm.adaptacionPostEntrega[0].nombre, 'CARLA COMPRADORA');

  assert.equal(crm.listosYPorCobrar.length, 1);
  assert.equal(crm.listosYPorCobrar[0].nombre, 'MARCO RETIRO');
  assert.equal(crm.listosYPorCobrar[0].saldo, 50);
});
