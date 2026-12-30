import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

export const ESCALA = { min: 1, max: 10 };
export const TIPOS = ['TINTO', 'BLANCO', 'ROSADO', 'ESPUMANTE', 'BLEND', 'LICORES'];
const ANIO_MIN = 1900;
const MAX_NOTAS = 1000;

const COLUMNAS = {
  foto: 'Foto',
  nombre: 'Nombre',
  bodega: 'Bodega',
  tipo: 'Tipo',
  cepa: 'Cepa',
  cosecha: 'Cosecha',
  pais: 'País',
  region: 'Región',
  puntaje: 'Puntaje',
  notas: 'Notas',
  cargar: 'Cargar',
};
const OBLIGATORIAS = ['foto', 'nombre', 'bodega', 'tipo'];

// Misma regla que el backend: mayúsculas y sin espacios en los extremos.
// Además unifica Unicode: "ó" puede venir como un carácter o como dos.
export const normalizar = (texto) =>
  String(texto ?? '').normalize('NFC').replace(/\s+/g, ' ').trim().toUpperCase();

export const lista = (texto) => [
  ...new Set(String(texto ?? '').split(/[,;]/).map(normalizar).filter(Boolean)),
];

function numero(valor) {
  if (valor === '' || valor == null) return null;
  return typeof valor === 'number' ? valor : Number(String(valor).trim().replace(',', '.'));
}

// Una celda de Excel puede ser texto con formato, un enlace o una fórmula.
function valorDeCelda(celda) {
  const v = celda.value;
  if (v == null) return '';
  if (typeof v !== 'object') return v;
  if (v.richText) return v.richText.map((t) => t.text).join('');
  if ('result' in v) return v.result ?? '';
  return v.text ?? '';
}

/** Filas de la planilla, cada una con su número y una función para leer sus celdas por clave. */
export async function leerFilas(archivo, { nombreHoja, columnas, obligatorias }) {
  const libro = new ExcelJS.Workbook();
  // Las imágenes no se usan y exceljs falla con las que guardan algunos programas, así que se quitan.
  const zip = await JSZip.loadAsync(await readFile(archivo));
  zip.remove('xl/drawings');
  await libro.xlsx.load(await zip.generateAsync({ type: 'nodebuffer' }), { ignoreNodes: ['drawing'] });
  const hoja = libro.getWorksheet(nombreHoja) ?? libro.worksheets[0];

  const indices = {};
  hoja.getRow(1).eachCell((celda, i) => {
    const titulo = normalizar(valorDeCelda(celda));
    for (const [clave, nombre] of Object.entries(columnas)) {
      if (normalizar(nombre) === titulo) indices[clave] = i;
    }
  });
  const faltan = obligatorias.filter((c) => !indices[c]).map((c) => columnas[c]);
  if (faltan.length) throw new Error(`Faltan columnas en la planilla: ${faltan.join(', ')}`);

  const filas = [];
  hoja.eachRow((fila, n) => {
    if (n === 1) return;
    const leer = (c) => (indices[c] ? valorDeCelda(fila.getCell(indices[c])) : '');
    if (!String(leer('foto')).trim() && !String(leer('nombre')).trim()) return;
    if (normalizar(leer('cargar')) === 'NO') return;
    filas.push({ fila: n, leer });
  });
  return filas;
}

export async function leerPlanilla(archivo) {
  const filas = await leerFilas(archivo, {
    nombreHoja: 'Vinos',
    columnas: COLUMNAS,
    obligatorias: OBLIGATORIAS,
  });
  return filas.map(({ fila, leer }) => ({
    fila,
    foto: String(leer('foto')).trim(),
    nombre: normalizar(leer('nombre')),
    bodega: normalizar(leer('bodega')),
    tipo: normalizar(leer('tipo')),
    cepa: lista(leer('cepa')),
    cosecha: numero(leer('cosecha')),
    pais: normalizar(leer('pais')),
    region: normalizar(leer('region')),
    puntaje: numero(leer('puntaje')),
    notas: String(leer('notas')).trim(),
  }));
}

/** Los nombres y las fotos no se pueden repetir dentro de la colección. */
export function buscarRepetidos(items) {
  const problemas = [];
  for (const campo of ['nombre', 'foto']) {
    const vistos = new Map();
    for (const item of items) {
      const valor = item[campo];
      if (!valor) continue;
      const otra = vistos.get(valor);
      if (otra) problemas.push(`Fila ${item.fila}: ${campo} repetido con la fila ${otra}: ${valor}`);
      else vistos.set(valor, item.fila);
    }
  }
  return problemas;
}

/** Devuelve los problemas como texto. Una lista vacía significa que se puede cargar. */
export function validarVinos(vinos, anioActual = new Date().getFullYear()) {
  const problemas = [];

  for (const v of vinos) {
    const mal = (texto) => problemas.push(`Fila ${v.fila}: ${texto}`);

    if (!v.nombre) mal('falta el nombre');
    if (!v.foto) mal('falta la foto');
    if (!v.bodega) mal('falta la bodega');
    if (!TIPOS.includes(v.tipo)) mal(`tipo "${v.tipo}" no válido (${TIPOS.join(', ')})`);

    if (
      v.puntaje !== null &&
      !(Number.isInteger(v.puntaje) && v.puntaje >= ESCALA.min && v.puntaje <= ESCALA.max)
    )
      mal(`el puntaje tiene que ser un entero entre ${ESCALA.min} y ${ESCALA.max}`);
    // En Scora las notas son parte de la evaluación, que no existe sin puntaje.
    if (v.puntaje === null && v.notas) mal('hay notas pero falta el puntaje');

    if (
      v.cosecha !== null &&
      !(Number.isInteger(v.cosecha) && v.cosecha >= ANIO_MIN && v.cosecha <= anioActual + 10)
    )
      mal('la cosecha no es un año válido');
    if (v.notas.length > MAX_NOTAS) mal(`las notas superan los ${MAX_NOTAS} caracteres`);
  }
  return [...problemas, ...buscarRepetidos(vinos)];
}

/** Ruta de la foto, sin permitir que salga de la carpeta de fotos. */
export function rutaFoto(carpeta, foto) {
  const base = path.resolve(carpeta);
  const ruta = path.resolve(base, ...foto.split(/[\\/]/));
  if (!ruta.startsWith(base + path.sep)) throw new Error(`Foto fuera de la carpeta: ${foto}`);
  return ruta;
}
