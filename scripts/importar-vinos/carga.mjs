import { readFile, rename, writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import { ESCALA, normalizar, rutaFoto, TIPOS } from './planilla.mjs';

const LADO_MAXIMO = 1600;

export const CAMPOS = [
  { name: 'Bodega', type: 'MULTI_STRING', required: true, valor: (v) => [v.bodega] },
  { name: 'Tipo', type: 'MULTI_STRING', required: true, options: TIPOS, valor: (v) => [v.tipo] },
  { name: 'Cepa', type: 'MULTI_STRING', valor: (v) => v.cepa },
  { name: 'Cosecha', type: 'YEAR', valor: (v) => v.cosecha },
  { name: 'País', type: 'MULTI_STRING', valor: (v) => (v.pais ? [v.pais] : []) },
  { name: 'Región', type: 'MULTI_STRING', valor: (v) => (v.region ? [v.region] : []) },
];

export const PUNTAJE_NUMERICO = {
  ratingType: 'NUMERIC',
  numericMin: ESCALA.min,
  numericMax: ESCALA.max,
  allowDecimals: false,
};

// Devuelve null si el vino no tiene puntaje: se carga sin evaluar.
const evaluacionDeVino = (v) =>
  v.puntaje === null ? null : { numericRating: v.puntaje, ...(v.notas && { notes: v.notas }) };

export const prepararFoto = (ruta) =>
  sharp(ruta, { failOn: 'error' }) // Acepta JPEG con defectos menores, que igual se ven bien.
    .rotate() // Aplica la orientación con la que se sacó la foto.
    .resize(LADO_MAXIMO, LADO_MAXIMO, { fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: 82 })
    .toBuffer();

export async function leerEstado(archivo) {
  try {
    return JSON.parse(await readFile(archivo, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return { vinos: {} };
    throw error;
  }
}

// Escribe aparte y renombra, para que un corte no deje el archivo a medias.
async function guardarEstado(archivo, estado) {
  await writeFile(`${archivo}.tmp`, JSON.stringify(estado, null, 2));
  await rename(`${archivo}.tmp`, archivo);
}

async function buscarOCrearColeccion(api, { nombre, campos, motor }, estado) {
  if (estado.coleccionId) return api.coleccion(estado.coleccionId);
  const existente = (await api.colecciones()).find((c) => normalizar(c.name) === normalizar(nombre));
  if (existente) {
    throw new Error(
      `Ya existe una colección "${existente.name}" que no creó este script. Usá otro nombre con --coleccion.`,
    );
  }
  return api.crearColeccion({
    name: nombre,
    ...motor,
    detailFields: campos.map(({ name, type, required = false, options }) => ({
      name,
      type,
      required,
      options,
    })),
  });
}

function armarDetalles(vino, campos, camposRemotos) {
  return campos.flatMap((campo) => {
    const remoto = camposRemotos.find((f) => f.name === campo.name);
    if (!remoto) throw new Error(`La colección no tiene el campo "${campo.name}"`);
    const valor = campo.valor(vino);
    if (valor === null || valor.length === 0) return [];
    return [
      {
        fieldId: remoto.id,
        ...(campo.type === 'YEAR' ? { valueNumber: valor } : { valueStringArray: valor }),
      },
    ];
  });
}

// Si la respuesta de la creación se perdió, el vino ya existe: se retoma ese.
async function crearItem(api, datos) {
  try {
    return await api.crearItem(datos);
  } catch (error) {
    if (error.status !== 409) throw error;
    const existente = (await api.items(datos.collectionId)).find((i) => i.name === datos.name);
    if (!existente) throw error;
    return existente;
  }
}

export async function cargar({
  api,
  vinos,
  carpetaFotos,
  coleccion,
  campos = CAMPOS,
  motor = PUNTAJE_NUMERICO,
  evaluacion = evaluacionDeVino,
  archivoEstado,
  limite = Infinity,
  avisar = console.log,
}) {
  const estado = await leerEstado(archivoEstado);
  const guardar = () => guardarEstado(archivoEstado, estado);

  const remota = await buscarOCrearColeccion(api, { nombre: coleccion, campos, motor }, estado);
  estado.coleccionId = remota.id;
  await guardar();

  const pendientes = vinos.filter((v) => !estado.vinos[v.foto]?.listo).slice(0, limite);
  const fallos = [];

  for (const [i, vino] of pendientes.entries()) {
    const avance = (estado.vinos[vino.foto] ??= {});
    try {
      if (!avance.itemId) {
        if (!avance.imagen) {
          const jpeg = await prepararFoto(rutaFoto(carpetaFotos, vino.foto));
          avance.imagen = await api.subirFoto(remota.id, jpeg);
          await guardar();
        }
        const item = await crearItem(api, {
          collectionId: remota.id,
          name: vino.nombre,
          ...avance.imagen,
          detailValues: armarDetalles(vino, campos, remota.detailFields),
        });
        avance.itemId = item.id;
        await guardar();
      }
      const datosEvaluacion = evaluacion(vino);
      if (datosEvaluacion) await api.evaluar({ itemId: avance.itemId, ...datosEvaluacion });
      avance.listo = true;
      await guardar();
      avisar(`[${i + 1}/${pendientes.length}] ${vino.nombre}`);
    } catch (error) {
      // Sin sesión o sin conexión fallarían todos los que siguen.
      if (error.status === 401 || error.status === 0) throw error;
      fallos.push({ vino, error });
      avisar(`[${i + 1}/${pendientes.length}] FALLÓ fila ${vino.fila}, ${vino.nombre}: ${error.message}`);
    }
  }
  return { coleccionId: remota.id, cargados: pendientes.length - fallos.length, fallos };
}
