import { buscarRepetidos, leerFilas, lista, normalizar } from './planilla.mjs';

export const CAMPOS_DESTILADOS = [
  { name: 'Categoría', type: 'MULTI_STRING', required: true, valor: (d) => [d.categoria] },
  { name: 'Tipo', type: 'MULTI_STRING', valor: (d) => (d.tipo ? [d.tipo] : []) },
  { name: 'País', type: 'MULTI_STRING', required: true, valor: (d) => d.pais },
];

const ME_GUSTA = { SI: true, 'SÍ': true, NO: false };

// Vacío: se carga sin evaluar.
export const evaluacionDeDestilado = (d) =>
  d.meGusta === '' ? null : { simpleRating: ME_GUSTA[d.meGusta] };

export async function leerDestilados(archivo) {
  const filas = await leerFilas(archivo, {
    nombreHoja: 'Destilados',
    columnas: {
      foto: 'Foto',
      nombre: 'Nombre',
      categoria: 'Categoría',
      tipo: 'Tipo',
      pais: 'País',
      meGusta: 'Me gusta',
      cargar: 'Cargar',
    },
    obligatorias: ['foto', 'nombre', 'categoria', 'pais'],
  });
  return filas.map(({ fila, leer }) => ({
    fila,
    foto: String(leer('foto')).trim(),
    nombre: normalizar(leer('nombre')),
    categoria: normalizar(leer('categoria')),
    tipo: normalizar(leer('tipo')),
    pais: lista(leer('pais')),
    meGusta: normalizar(leer('meGusta')),
  }));
}

/** Devuelve los problemas como texto. Una lista vacía significa que se puede cargar. */
export function validarDestilados(destilados) {
  const problemas = [];
  for (const d of destilados) {
    if (!d.nombre) problemas.push(`Fila ${d.fila}: falta el nombre`);
    if (!d.foto) problemas.push(`Fila ${d.fila}: falta la foto`);
    if (!d.categoria) problemas.push(`Fila ${d.fila}: falta la categoría`);
    if (!d.pais.length) problemas.push(`Fila ${d.fila}: falta el país`);
    if (d.meGusta !== '' && !Object.hasOwn(ME_GUSTA, d.meGusta))
      problemas.push(`Fila ${d.fila}: "Me gusta" tiene que ser Sí, No o quedar vacío`);
  }
  return [...problemas, ...buscarRepetidos(destilados)];
}
