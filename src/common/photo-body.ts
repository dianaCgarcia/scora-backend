import { INestApplication } from '@nestjs/common';
import { json, NextFunction, Request, Response } from 'express';

/**
 * Sube el límite del JSON (100 KB por defecto) solo en la ruta que recibe una
 * foto. Va envuelto: si Nest encuentra un middleware llamado "jsonParser", no
 * registra el suyo y todas las demás rutas se quedan sin body.
 */
export function allowPhotoBody(app: INestApplication, path: string) {
  const parseBody = json({ limit: '6mb' });

  app.use(path, (req: Request, res: Response, next: NextFunction) =>
    parseBody(req, res, next),
  );
}
