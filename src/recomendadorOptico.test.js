import test from 'node:test';
import assert from 'node:assert/strict';
import { generarRecomendacionesOpticas } from './recomendadorOptico.js';

test('sin graduacion ni montura ni notas devuelve lista vacia', () => {
  assert.deepEqual(generarRecomendacionesOpticas({}), []);
});

test('sugiere Progresivo cuando hay adicion e Hiperreducido en medidas >= 6.00 D', () => {
  const recs = generarRecomendacionesOpticas({
    esfera_od: '-5.50',
    cilindro_od: '-1.25',
    adicion_od: '2.00',
    esfera_oi: '-5.00',
    cilindro_oi: '-0.75',
    adicion_oi: '2.00',
    notas_clinicas: 'Trabajo frente a computador 8 horas'
  });

  const diseno = recs.find(r => r.campo === 'tipo_lente');
  const material = recs.find(r => r.campo === 'material_lente');
  const tratam = recs.find(r => r.esCheckbox);

  assert.equal(diseno?.valor, 'Progresivo');
  assert.equal(diseno?.aplicado, false);
  assert.equal(material?.valor, 'Hiperreducido');
  assert.equal(tratam?.campo, 'tratam_azul');
});

test('sugiere Policarbonato para monturas al aire o ranuradas aunque la medida sea baja', () => {
  const recs = generarRecomendacionesOpticas({
    esfera_od: '-0.75',
    esfera_oi: '-0.50',
    tipo_armazon: 'Al Aire',
    material_lente: 'Policarbonato'
  });

  const material = recs.find(r => r.campo === 'material_lente');
  assert.equal(material?.valor, 'Policarbonato');
  assert.equal(material?.aplicado, true);
});

test('sugiere Fotocromatico cuando las notas mencionan fotofobia o sol', () => {
  const recs = generarRecomendacionesOpticas({
    esfera_od: '-1.25',
    notas_clinicas: 'Paciente reporta fotofobia intensa en exterior y sol'
  });

  const tratam = recs.find(r => r.esCheckbox);
  assert.equal(tratam?.campo, 'tratam_foto');
});
