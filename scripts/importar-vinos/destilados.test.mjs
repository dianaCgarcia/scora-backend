import ExcelJS from 'exceljs';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { evaluacionDeDestilado, leerDestilados, validarDestilados } from './destilados.mjs';

const destilado = (cambios = {}) => ({
  fila: 2,
  foto: 'Ron/Cuba/a.jpg',
  nombre: 'HAVANA CLUB',
  categoria: 'RON',
  tipo: '',
  pais: ['CUBA'],
  meGusta: '',
  ...cambios,
});

test('el tipo es opcional', () => {
  assert.deepEqual(validarDestilados([destilado()]), []);
});

for (const [caso, cambios] of [
  ['sin nombre', { nombre: '' }],
  ['sin foto', { foto: '' }],
  ['sin categoría', { categoria: '' }],
  ['con "Me gusta" inválido', { meGusta: 'QUIZÁS' }],
  ['sin país', { pais: [] }],
]) {
  test(`detecta destilado ${caso}`, () => {
    assert.equal(validarDestilados([destilado(cambios)]).length, 1);
  });
}

test('"Me gusta" es Sí, No o sin evaluar', () => {
  assert.deepEqual(evaluacionDeDestilado(destilado({ meGusta: 'SÍ' })), { simpleRating: true });
  assert.deepEqual(evaluacionDeDestilado(destilado({ meGusta: 'NO' })), { simpleRating: false });
  assert.equal(evaluacionDeDestilado(destilado()), null);
});

test('detecta destilados repetidos', () => {
  const problemas = validarDestilados([destilado(), destilado({ fila: 3, foto: 'b.jpg' })]);
  assert.match(problemas[0], /Fila 3: nombre repetido con la fila 2/);
});

test('leerDestilados separa países y saltea las filas con Cargar en No', async (t) => {
  const carpeta = await mkdtemp(path.join(tmpdir(), 'destilados-'));
  t.after(() => rm(carpeta, { recursive: true }));
  const archivo = path.join(carpeta, 'destilados.xlsx');
  const libro = new ExcelJS.Workbook();
  const hoja = libro.addWorksheet('Destilados');
  hoja.addRow(['Cargar', 'Nombre', 'Categoría', 'Tipo', 'País', 'Foto']);
  hoja.addRow(['Sí', 'Plantation', 'Ron', '', 'Barbados, Jamaica', 'a.jpg']);
  hoja.addRow(['No', 'Otro', 'Ron', '', 'Cuba', 'b.jpg']);
  await libro.xlsx.writeFile(archivo);

  const leidos = await leerDestilados(archivo);
  assert.equal(leidos.length, 1);
  assert.deepEqual(leidos[0].pais, ['BARBADOS', 'JAMAICA']);
});
