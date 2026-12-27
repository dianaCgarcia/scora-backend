const INTENTOS = 5;
const TIMEOUT_MS = 90_000; // Render gratis puede tardar cerca de un minuto en despertar.
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

export class ErrorApi extends Error {
  constructor(status, mensaje) {
    super(mensaje);
    this.status = status;
  }
}

/** fetch que reintenta ante cortes de red, 429 y 5xx. */
async function pedir(url, opciones, pausaMs) {
  for (let intento = 1; ; intento++) {
    let fallo;
    try {
      const res = await fetch(url, { ...opciones, signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (res.ok) return res;
      const cuerpo = await res.text();
      let mensaje = cuerpo.slice(0, 300);
      try {
        mensaje = [JSON.parse(cuerpo).message].flat().join('; ');
      } catch {
        // No era JSON: queda el texto tal cual.
      }
      fallo = new ErrorApi(res.status, `${res.status} ${mensaje}`);
      if (res.status < 500 && res.status !== 429) throw fallo;
    } catch (error) {
      if (error === fallo) throw error;
      fallo = new ErrorApi(0, `Sin conexión: ${error.cause?.message ?? error.message}`);
    }
    if (intento === INTENTOS) throw fallo;
    await esperar(pausaMs * 2 ** (intento - 1));
  }
}

export function crearApi(baseUrl, { pausaMs = 1000 } = {}) {
  const base = `${baseUrl.replace(/\/+$/, '').replace(/\/api$/, '')}/api`;
  let token;

  async function json(metodo, ruta, cuerpo) {
    const res = await pedir(
      base + ruta,
      {
        method: metodo,
        headers: {
          ...(cuerpo && { 'Content-Type': 'application/json' }),
          ...(token && { Authorization: `Bearer ${token}` }),
        },
        body: cuerpo && JSON.stringify(cuerpo),
      },
      pausaMs,
    );
    return res.json();
  }

  return {
    async login(email, password) {
      const sesion = await json('POST', '/auth/login', { email, password });
      token = sesion.token;
      return sesion.user;
    },
    colecciones: () => json('GET', '/collections'),
    coleccion: (id) => json('GET', `/collections/${id}`),
    crearColeccion: (datos) => json('POST', '/collections', datos),
    items: (coleccionId) => json('GET', `/items/collection/${coleccionId}`),
    crearItem: (datos) => json('POST', '/items', datos),
    evaluar: (datos) => json('POST', '/evaluations', datos),
    async subirFoto(coleccionId, jpeg) {
      const contentType = 'image/jpeg';
      const { uploadUrl, key, publicUrl } = await json('POST', '/uploads/presign', {
        collectionId: coleccionId,
        contentType,
      });
      await pedir(
        uploadUrl,
        { method: 'PUT', body: jpeg, headers: { 'Content-Type': contentType } },
        pausaMs,
      );
      return { imagePublicId: key, imageUrl: publicUrl };
    },
  };
}
