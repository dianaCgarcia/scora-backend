import { existsSync } from 'node:fs';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { parseArgs } from 'node:util';
import sharp from 'sharp';
import { crearApi } from './api.mjs';
import { CAMPOS, cargar } from './carga.mjs';
import {
  CAMPOS_DESTILADOS,
  evaluacionDeDestilado,
  leerDestilados,
  validarDestilados,
} from './destilados.mjs';
import { leerPlanilla, rutaFoto, validarVinos } from './planilla.mjs';

// El avance de cada tipo va en su propio archivo: comparten carpeta sin mezclarse.
const TIPOS_DE_CARGA = {
  vinos: {
    coleccion: 'Vinos',
    opciones: { campos: CAMPOS },
    leer: leerPlanilla,
    validar: validarVinos,
    avance: 'avance',
  },
  destilados: {
    coleccion: 'Destilados',
    opciones: {
      campos: CAMPOS_DESTILADOS,
      motor: { ratingType: 'SIMPLE' },
      evaluacion: evaluacionDeDestilado,
    },
    leer: leerDestilados,
    validar: validarDestilados,
    avance: 'avance-destilados',
  },
};

const AYUDA = `Uso:
  node importar.mjs validar --planilla vinos.xlsx --fotos CARPETA
  node importar.mjs cargar  --planilla vinos.xlsx --fotos CARPETA --api URL [--limite 10] [--coleccion Vinos]

Para destilados, agregá --tipo destilados a cualquiera de los dos.

"validar" revisa la planilla y las fotos, sin conectarse a ningún servidor.
"cargar" pide email y contraseña de Scora (o usa SCORA_EMAIL y SCORA_PASSWORD).`;

function preguntar(texto, { oculto = false } = {}) {
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl.question(texto, (respuesta) => {
      rl.close();
      if (oculto) process.stdout.write('\n');
      resolve(respuesta.trim());
    });
    if (oculto) rl._writeToOutput = () => {};
  });
}

async function validarFotos(vinos, carpeta) {
  const problemas = [];
  for (const v of vinos) {
    if (!v.foto) continue;
    try {
      const ruta = rutaFoto(carpeta, v.foto);
      if (!existsSync(ruta)) throw new Error('no está en la carpeta');
      await sharp(ruta).metadata();
    } catch (error) {
      problemas.push(`Fila ${v.fila}: no se puede usar la foto "${v.foto}" (${error.message})`);
    }
  }
  return problemas;
}

async function main() {
  const { values: op, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      planilla: { type: 'string' },
      fotos: { type: 'string' },
      api: { type: 'string' },
      limite: { type: 'string' },
      coleccion: { type: 'string' },
      tipo: { type: 'string', default: 'vinos' },
    },
  });
  const comando = positionals[0];
  const tipo = Object.hasOwn(TIPOS_DE_CARGA, op.tipo) ? TIPOS_DE_CARGA[op.tipo] : null;
  const limite = op.limite === undefined ? Infinity : Number(op.limite);
  if (
    !tipo ||
    !['validar', 'cargar'].includes(comando) ||
    !op.planilla ||
    !op.fotos ||
    (comando === 'cargar' && !op.api) ||
    !(limite > 0)
  ) {
    console.log(AYUDA);
    process.exitCode = 1;
    return;
  }

  const vinos = await tipo.leer(op.planilla);
  const problemas = [...tipo.validar(vinos), ...(await validarFotos(vinos, op.fotos))];
  if (problemas.length) {
    console.log(problemas.join('\n'));
    console.log(`\n${problemas.length} problemas para corregir. No se cargó nada.`);
    process.exitCode = 1;
    return;
  }
  console.log(`${vinos.length} ${op.tipo} listos para cargar.`);
  if (comando === 'validar') return;

  const api = crearApi(op.api);
  const email = process.env.SCORA_EMAIL ?? (await preguntar('Email de Scora: '));
  const password =
    process.env.SCORA_PASSWORD ?? (await preguntar('Contraseña: ', { oculto: true }));
  await api.login(email, password);

  // Un archivo de avance por servidor: lo cargado en el local no cuenta para Render.
  const servidor = new URL(op.api).host.replace(/[^a-z0-9.-]/gi, '_');
  const archivoEstado = path.join(path.dirname(path.resolve(op.planilla)), `${tipo.avance}-${servidor}.json`);

  const { cargados, fallos } = await cargar({
    api,
    vinos,
    carpetaFotos: op.fotos,
    coleccion: op.coleccion ?? tipo.coleccion,
    ...tipo.opciones,
    archivoEstado,
    limite,
  });
  console.log(`\nCargados: ${cargados}. Con error: ${fallos.length}.`);
  if (fallos.length) process.exitCode = 1;
}

main().catch((error) => {
  console.error(`\nSe detuvo la carga: ${error.message}\nVolvé a correr el mismo comando para continuar.`);
  process.exitCode = 1;
});
