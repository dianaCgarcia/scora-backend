import { buscarRepetidos, leerFilas, lista, normalizar } from './planilla.mjs';

export const CAMPOS_DESTILADOS = [
  { name: 'Categoría', type: 'MULTI_STRING', required: true, valor: (d) => [d.categoria] },
  { name: 'Tipo', type: 'MULTI_STRING', valor: (d) => (d.tipo ? [d.tipo] : []) },
  { name: 'País', type: 'MULTI_STRING', required: true, valor: (d) => d.pais },
];

export async function leerDestilados(archivo) {
  const filas = await leerFilas(archivo, {
    nombreHoja: 'Destilados',
    columnas: {
      foto: 'Foto',
      nombre: 'Nombre',
      categoria: 'Categoría',
      tipo: 'Tipo',
      pais: 'País',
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
    puntaje: null, // Se cargan sin evaluar.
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
  }
  return [...problemas, ...buscarRepetidos(destilados)];
}
