import test from 'node:test';
import assert from 'node:assert/strict';
import {
  unificarPedidos, filtrarPedidos, filtrarTarifario,
  calcularEstadisticas, calcularAnaliticaPeriodos, calcularConversionYRotacion, prefijoDelMesActual
} from './estadisticas.js';

// Estas funciones no tenian pruebas: vivian dentro de useGestor.js, que necesita
// un navegador. Aqui se prueban de verdad, y es aqui donde se protege el dinero:
// si una venta se contara dos veces, los ingresos del panel estarian inflados y
// la decision de cerrar el mes se tomaria sobre una cifra falsa.

// --- Unificar las tres fuentes ------------------------------------------------

test('la misma venta en historial y en locales NO se cuenta dos veces', () => {
  // El historial trae la CONSULTA (id distinto); la lista local trae la VENTA.
  // Sin unificacion, el panel sumaria el mismo importe dos veces.
  const resultado = unificarPedidos({
    historial: [{ id: 'c1', pedido_id: 'v1', venta: '100', abono: '0', estado: 'Entregado' }],
    ventasLocales: [{ id: 'v1', pedido_id: 'v1', venta: '100', abono: '0', estado: 'Entregado' }]
  });
  assert.equal(resultado.length, 1, 'debe quedar UNA sola fila');
});

test('se queda con la version mas reciente (la que mas abonado tiene)', () => {
  const resultado = unificarPedidos({
    historial: [{ id: 'v1', pedido_id: 'v1', venta: '100', abono: '0' }],
    ventasLocales: [{ id: 'v1', pedido_id: 'v1', venta: '100', abono: '40' }]
  });
  assert.equal(resultado.length, 1);
  assert.equal(resultado[0].abono, 40, 'debe conservar el abono mas alto');
});

test('un reembolso o anulacion local pendiente NO es pisado por un abono sincronizado viejo', () => {
  const reembolsada = unificarPedidos({
    historial: [{ id: 'c1', pedido_id: 'v1', venta: '100', abono: '60', estado: 'En laboratorio', syncStatus: 'synced' }],
    ventasLocales: [{ id: 'v1', pedido_id: 'v1', venta: '100', abono: '20', estado: 'En laboratorio', syncStatus: 'pending' }]
  });
  assert.equal(reembolsada.length, 1);
  assert.equal(reembolsada[0].abono, 20, 'debe prevalecer el saldo tras el reembolso local pendiente');

  const anulada = unificarPedidos({
    ventasLocales: [{ id: 'v2', pedido_id: 'v2', venta: '100', abono: '0', estado: 'Anulado', syncStatus: 'pending' }],
    historial: [{ id: 'c2', pedido_id: 'v2', venta: '100', abono: '50', estado: 'En laboratorio', syncStatus: 'synced' }]
  });
  assert.equal(anulada.length, 1);
  assert.equal(anulada[0].estado, 'Anulado');
  assert.equal(anulada[0].abono, 0);
});

test('las ventas de paciente archivado tambien entran', () => {
  const resultado = unificarPedidos({
    historial: [],
    ventasArchivadas: [{ id: 'v9', pedido_id: 'v9', venta: '50', abono: '0' }]
  });
  assert.equal(resultado.length, 1, 'una venta archivada sigue siendo una venta');
});

test('una consulta clinica suelta NO cuenta como venta', () => {
  // Sin pedido_id, sin importe y sin armazon: es una consulta, no una venta.
  const resultado = unificarPedidos({
    historial: [{ id: 'c1', pedido_id: '', venta: '', abono: '0', codigo_armazon: '' }]
  });
  assert.equal(resultado.length, 0, 'una consulta sin venta no debe inflar el panel');
});

test('listas vacias o nulas no rompen nada', () => {
  assert.deepEqual(unificarPedidos(), []);
  assert.deepEqual(unificarPedidos({}), []);
  assert.deepEqual(unificarPedidos({ historial: null, ventasLocales: null }), []);
});

// --- Filtrados ---------------------------------------------------------------

const PEDIDOS = [
  { nombre: 'Juan Perez', cedula: '1712345678' },
  { nombre: 'Maria Lopez', cedula: '0912345678' },
  { nombre: 'CONSUMIDOR FINAL', cedula: '9999999999' }
];

test('filtra por nombre o cedula, sin distinguir mayusculas', () => {
  assert.equal(filtrarPedidos(PEDIDOS, 'lopez').length, 1);
  assert.equal(filtrarPedidos(PEDIDOS, 'MARIA').length, 1);
  assert.equal(filtrarPedidos(PEDIDOS, '1712').length, 1);
});

test('sin termino devuelve la lista completa', () => {
  assert.equal(filtrarPedidos(PEDIDOS, '').length, 3);
  assert.equal(filtrarPedidos(PEDIDOS).length, 3);
});

test('un filtro sin resultados devuelve lista vacia, no un error', () => {
  assert.deepEqual(filtrarPedidos(PEDIDOS, 'zzzz'), []);
});

test('el tarifario se filtra por tipo, material o rango', () => {
  const tarifas = [
    { tipo_lente: 'Monofocal', material: 'Plastico', rango_medida: 'BAJO' },
    { tipo_lente: 'Bifocal', material: 'Policarbonato', rango_medida: 'ALTO' }
  ];
  assert.equal(filtrarTarifario(tarifas, 'bifocal').length, 1);
  assert.equal(filtrarTarifario(tarifas, 'policarb').length, 1);
  assert.equal(filtrarTarifario(tarifas, 'alto').length, 1);
  assert.equal(filtrarTarifario(tarifas, '').length, 2);
});

// --- Estadisticas ------------------------------------------------------------

const MES = '2026-10';

test('suma ingresos y descuenta costos', () => {
  const stats = calcularEstadisticas({
    pedidos: [{ venta: '100', abono: '0', costo_lunas_int: '30', fecha_venta: '2026-10-05', cedula: '171', nombre: 'JUAN' }],
    historial: [],
    mesActual: MES
  });
  assert.equal(stats.ventasTotal, 100);
  assert.equal(stats.gastosTotal, 30);
  assert.equal(stats.utilidadTotal, 70);
});

test('aplica el descuento antes de sumar ingresos', () => {
  const stats = calcularEstadisticas({
    pedidos: [{ venta: '100', descuento: '10', abono: '0', fecha_venta: '2026-10-05', cedula: '171', nombre: 'JUAN' }],
    historial: [], mesActual: MES
  });
  assert.equal(stats.ventasTotal, 90, '100 con 10% de descuento son 90');
});

test('una venta ANULADA no cuenta como ingreso', () => {
  const stats = calcularEstadisticas({
    pedidos: [{ venta: '500', abono: '0', estado: 'Anulado', fecha_venta: '2026-10-05', cedula: '171', nombre: 'JUAN' }],
    historial: [], mesActual: MES
  });
  assert.equal(stats.ventasTotal, 0, 'lo anulado no es dinero cobrado');
});

test('el saldo pendiente suma lo que falta por cobrar', () => {
  const stats = calcularEstadisticas({
    pedidos: [
      { venta: '100', abono: '40', estado: 'Entregado', fecha_venta: '2026-10-01', cedula: '1', nombre: 'A' },
      { venta: '80', abono: '0', estado: 'En laboratorio', fecha_venta: '2026-10-02', cedula: '2', nombre: 'B' }
    ],
    historial: [], mesActual: MES
  });
  assert.equal(stats.abonosPendientes, 140, '60 + 80 pendientes');
});

test('una venta ya pagada no genera saldo pendiente', () => {
  const stats = calcularEstadisticas({
    pedidos: [{ venta: '100', abono: '100', estado: 'Entregado', fecha_venta: '2026-10-01', cedula: '1', nombre: 'A' }],
    historial: [], mesActual: MES
  });
  assert.equal(stats.abonosPendientes, 0);
});

test('el mes actual se separa del historico', () => {
  const stats = calcularEstadisticas({
    pedidos: [
      { venta: '100', abono: '0', fecha_venta: '2026-10-05', cedula: '1', nombre: 'A' },
      { venta: '50', abono: '0', fecha_venta: '2026-09-05', cedula: '2', nombre: 'B' }
    ],
    historial: [], mesActual: MES
  });
  assert.equal(stats.ventasMes, 100, 'solo la de octubre');
  assert.equal(stats.ventasTotal, 150, 'las dos cuentan en el total');
});

test('el consumidor final NO cuenta como paciente', () => {
  const stats = calcularEstadisticas({
    pedidos: [
      { venta: '100', abono: '0', fecha_venta: '2026-10-01', cedula: '9999999999', nombre: 'CONSUMIDOR FINAL' },
      { venta: '50', abono: '0', fecha_venta: '2026-10-01', cedula: '1712345678', nombre: 'JUAN' }
    ],
    historial: [], mesActual: MES
  });
  assert.equal(stats.totalPacientes, 1, 'la cedula 9999999999 no es un paciente');
});

test('cuenta cada paciente una sola vez aunque tenga muchas visitas', () => {
  const stats = calcularEstadisticas({
    pedidos: [],
    historial: [
      { cedula: '1712345678', nombre: 'JUAN' },
      { cedula: '1712345678', nombre: 'JUAN' },
      { cedula: '0911111111', nombre: 'MARIA' }
    ]
  });
  assert.equal(stats.totalPacientes, 2);
  assert.equal(stats.total, 3, 'pero las consultas si se cuentan todas');
});

test('datos raros dan ceros en vez de romper el panel', () => {
  const stats = calcularEstadisticas({ pedidos: null, historial: null });
  assert.equal(stats.ventasTotal, 0);
  assert.equal(stats.totalPacientes, 0);
  assert.deepEqual(calcularEstadisticas(), {
    ventasMes: 0, gastosMes: 0, utilidadNeta: 0,
    ventasTotal: 0, gastosTotal: 0, utilidadTotal: 0,
    abonosPendientes: 0, totalPacientes: 0, total: 0
  });
});

test('el prefijo del mes tiene el formato AAAA-MM', () => {
  // Las fechas se escriben CON EL DESFASE DEL NEGOCIO (UTC-5). Antes se usaba
  // `new Date(2026, 0, 1)`, que significa "medianoche en el equipo que ejecuta
  // las pruebas": en un servidor en UTC eso cae el 31 de diciembre en Guayaquil
  // y la prueba fallaba segun donde corriera, no por un fallo real.
  assert.equal(prefijoDelMesActual(new Date('2026-10-04T12:00:00-05:00')), '2026-10');
  assert.equal(prefijoDelMesActual(new Date('2026-01-01T00:00:00-05:00')), '2026-01');
  assert.equal(prefijoDelMesActual(new Date('2027-12-31T23:59:00-05:00')), '2027-12');
  assert.match(prefijoDelMesActual(), /^\d{4}-\d{2}$/);
});

test('el mes se decide en la zona del negocio, no en la del equipo', () => {
  // Una venta registrada a las 03:00 UTC del 1 de enero es, en Guayaquil,
  // todavia 31 de diciembre: el panel debe contarla en diciembre.
  assert.equal(prefijoDelMesActual(new Date('2026-01-01T03:00:00Z')), '2025-12');
  // Y a partir de las 05:00 UTC ya es 1 de enero en Guayaquil.
  assert.equal(prefijoDelMesActual(new Date('2026-01-01T05:00:00Z')), '2026-01');
});

test('calcularAnaliticaPeriodos desglosa mes, anio e historico con descuentos y cobros reales', () => {
  const analitica = calcularAnaliticaPeriodos({
    mesActual: '2026-10',
    pedidos: [
      { venta: '100', descuento: '10', abono: '50', tipo_lente: 'Monofocal', estado: 'En laboratorio', fecha_venta: '2026-10-12' },
      { venta: '80', descuento: '0', abono: '80', codigo_armazon: 'ARM-01', estado: 'Entregado', fecha_venta: '2026-05-03' },
      { venta: '25', descuento: '0', abono: '25', accesorio_id: '4', estado: 'Entregado', fecha_venta: '2025-11-20' },
      { venta: '300', descuento: '0', abono: '100', tipo_lente: 'Progresivo', estado: 'Anulado', fecha_venta: '2026-10-15' }
    ],
    historial: [
      { id: 'c1', nombre: 'MARIA', fecha: '2026-10-12 10:00' },
      { id: 'remote:c1', nombre: 'MARIA', fecha: '2026-10-12 10:00' },
      { id: 'c2', nombre: 'PEDRO', fecha: '2026-03-08 09:00' },
      { id: 'c3', nombre: 'LUISA', fecha: '2025-08-01 11:00' },
      { id: 'c4', nombre: 'CONSUMIDOR FINAL', fecha: '2026-10-12 12:00' },
      { id: 'c5', nombre: 'ARCHIVADO', fecha: '2026-10-12 15:00', archived_at: '2026-10-13T00:00:00Z' }
    ]
  });

  // Octubre 2026: 100 - 10% = 90 neto, 50 cobrado, 40 por cobrar, 1 lente, 1 consulta unica
  assert.equal(analitica.ingresosMes, 90);
  assert.equal(analitica.cobradoMes, 50);
  assert.equal(analitica.porCobrarMes, 40);
  assert.equal(analitica.lentesVendidosMes, 1);
  assert.equal(analitica.consultasMes, 1);

  // Anio 2026: 90 + 80 = 170 neto, 50 + 80 = 130 cobrado, 40 por cobrar, 2 lentes, 2 consultas
  assert.equal(analitica.ingresosAnio, 170);
  assert.equal(analitica.cobradoAnio, 130);
  assert.equal(analitica.porCobrarAnio, 40);
  assert.equal(analitica.lentesVendidosAnio, 2);
  assert.equal(analitica.consultasAnio, 2);

  // Historico total: 170 + 25 (accesorio 2025) = 195 neto, 155 cobrado, 40 por cobrar, 2 lentes, 3 consultas
  assert.equal(analitica.ingresosTotales, 195);
  assert.equal(analitica.totalCobrado, 155);
  assert.equal(analitica.porCobrar, 40);
  assert.equal(analitica.lentesVendidos, 2);
  assert.equal(analitica.totalConsultas, 3);
});

test('calcularConversionYRotacion mide conversion examen -> venta y detecta armazones estancados', () => {
  const res = calcularConversionYRotacion({
    mesActual: '2026-12',
    hoy: '2026-12-10',
    historial: [
      { id: '1', cedula: '171001', nombre: 'PACIENTE COMPRADOR', fecha: '2026-12-03', esfera_od: '-1.50' },
      { id: '2', cedula: '171002', nombre: 'PACIENTE SOLO RECETA', fecha: '2026-12-04', esfera_od: '-2.00' },
      { id: '3', cedula: '171003', nombre: 'ALTA RAPIDA SIN RX', fecha: '2026-12-05', esfera_od: '' }
    ],
    pedidos: [
      { pedido_id: 'p1', cedula: '171001', nombre: 'PACIENTE COMPRADOR', fecha_venta: '2026-12-03', codigo_armazon: 'ACTIVO-01', venta: '120', estado: 'En laboratorio' },
      { pedido_id: 'p2', cedula: '171099', nombre: 'ANTERIOR', fecha_venta: '2026-06-01', codigo_armazon: 'LENTO-99', venta: '95', estado: 'Entregado' }
    ],
    inventario: [
      { id: 1, categoria: 'Armazon', codigo: 'ACTIVO-01', tipo_armazon: 'Completo', material: 'Acetato', stock: 3, precio: 45, created_at: '2026-11-01' },
      { id: 2, categoria: 'Armazon', codigo: 'LENTO-99', tipo_armazon: 'Semi al Aire', material: 'Metal', stock: 2, precio: 60, created_at: '2026-01-10' },
      { id: 3, categoria: 'Armazon', codigo: 'NUNCA-00', tipo_armazon: 'Al Aire', material: 'Titanio', stock: 1, precio: 85, created_at: '2026-08-01' }
    ]
  });

  // De 2 pacientes con refraccion real en diciembre, 1 compro (50%)
  assert.equal(res.examinadosMes, 2);
  assert.equal(res.convertidosMes, 1);
  assert.equal(res.recetasSinCompraMes, 1);
  assert.equal(res.tasaConversionMes, 50);

  // LENTO-99 (>190 dias desde ultima venta) y NUNCA-00 (>130 dias sin ninguna venta) salen estancados; ACTIVO-01 no
  assert.equal(res.armazonesEstancados.length, 2);
  assert.deepEqual(res.armazonesEstancados.map(a => a.codigo), ['LENTO-99', 'NUNCA-00']);
  assert.equal(res.capitalEstancado, 205);
});