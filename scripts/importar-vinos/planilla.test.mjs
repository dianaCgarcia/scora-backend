import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { leerPlanilla, normalizar, rutaFoto, validarVinos } from './planilla.mjs';

const vino = (cambios = {}) => ({
  fila: 2,
  foto: 'Tannat/8-10 Pisano.jpg',
  nombre: 'PISANO TANNAT 2023',
  bodega: 'PISANO',
  tipo: 'TINTO',
  cepa: ['TANNAT'],
  cosecha: 2023,
  pais: 'URUGUAY',
  region: '',
  puntaje: 8,
  notas: '',
  ...cambios,
});

test('un vino completo no tiene problemas', () => {
  assert.deepEqual(validarVinos([vino()]), []);
});

test('la cosecha y el puntaje son opcionales', () => {
  assert.deepEqual(validarVinos([vino({ cosecha: null, puntaje: null })]), []);
});

for (const [caso, cambios] of [
  ['sin bodega', { bodega: '' }],
  ['tipo desconocido', { tipo: 'NARANJO' }],
  ['notas sin puntaje', { puntaje: null, notas: 'Frutado' }],
  ['puntaje con decimales', { puntaje: 7.5 }],
  ['puntaje fuera de escala', { puntaje: 11 }],
  ['puntaje que no es un número', { puntaje: NaN }],
  ['cosecha inválida', { cosecha: 20 }],
]) {
  test(`detecta: ${caso}`, () => {
    assert.equal(validarVinos([vino(cambios)]).length, 1);
  });
}

test('detecta nombres repetidos', () => {
  const problemas = validarVinos([vino(), vino({ fila: 3, foto: 'otra.jpg' })]);
  assert.match(problemas[0], /Fila 3: nombre repetido con la fila 2/);
});

test('normalizar unifica mayúsculas, espacios y acentos', () => {
  assert.equal(normalizar('  Garzo\u0301n '), 'GARZÓN');
});

test('rutaFoto no permite salir de la carpeta', () => {
  assert.equal(rutaFoto('/fotos', 'Tannat\\a.jpg'), path.resolve('/fotos/Tannat/a.jpg'));
  assert.throws(() => rutaFoto('/fotos', '../secreto.jpg'));
});

test('leerPlanilla ignora las imágenes, aunque exceljs no sepa leerlas', async (t) => {
  const libro = new ExcelJS.Workbook();
  const hoja = libro.addWorksheet('Vinos');
  hoja.addRow(['Foto', 'Nombre', 'Bodega', 'Tipo']);
  hoja.addRow(['a.jpg', 'Pisano Tannat', 'Pisano', 'Tinto']);
  const zip = await JSZip.loadAsync(await libro.xlsx.writeBuffer());
  zip.file('xl/drawings/drawing1.xml', '<wsDr xmlns="x"/>');
  zip.file('xl/drawings/_rels/drawing1.xml.rels', '<Relationships/>');

  const carpeta = await mkdtemp(path.join(tmpdir(), 'vinos-'));
  t.after(() => rm(carpeta, { recursive: true }));
  const archivo = path.join(carpeta, 'vinos.xlsx');
  await writeFile(archivo, await zip.generateAsync({ type: 'nodebuffer' }));

  const [leido] = await leerPlanilla(archivo);
  assert.equal(leido.nombre, 'PISANO TANNAT');
});
