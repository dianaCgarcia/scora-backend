import { existsSync } from 'node:fs';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { parseArgs } from 'node:util';
import sharp from 'sharp';
import { crearApi } from './api.mjs';
import { cargar } from './carga.mjs';
import { leerPlanilla, rutaFoto, validarVinos } from './planilla.mjs';

const AYUDA = `Uso:
  node importar.mjs validar --planilla vinos.xlsx --fotos CARPETA
  node importar.mjs cargar  --planilla vinos.xlsx --fotos CARPETA --api URL [--limite 10] [--coleccion Vinos]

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
      coleccion: { type: 'string', default: 'Vinos' },
    },
  });
  const comando = positionals[0];
  const limite = op.limite === undefined ? Infinity : Number(op.limite);
  if (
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

  const vinos = await leerPlanilla(op.planilla);
  const problemas = [...validarVinos(vinos), ...(await validarFotos(vinos, op.fotos))];
  if (problemas.length) {
    console.log(problemas.join('\n'));
    console.log(`\n${problemas.length} problemas para corregir. No se cargó nada.`);
    process.exitCode = 1;
    return;
  }
  console.log(`${vinos.length} vinos listos para cargar.`);
  if (comando === 'validar') return;

  const api = crearApi(op.api);
  const email = process.env.SCORA_EMAIL ?? (await preguntar('Email de Scora: '));
  const password =
    process.env.SCORA_PASSWORD ?? (await preguntar('Contraseña: ', { oculto: true }));
  await api.login(email, password);

  // Un archivo de avance por servidor: lo cargado en el local no cuenta para Render.
  const servidor = new URL(op.api).host.replace(/[^a-z0-9.-]/gi, '_');
  const archivoEstado = path.join(path.dirname(path.resolve(op.planilla)), `avance-${servidor}.json`);

  const { cargados, fallos } = await cargar({
    api,
    vinos,
    carpetaFotos: op.fotos,
    coleccion: op.coleccion,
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
