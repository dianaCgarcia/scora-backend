import { Body, Controller, INestApplication, Post } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { App } from 'supertest/types';
import request from 'supertest';
import { allowPhotoBody } from './photo-body';

@Controller()
class EchoController {
  @Post(['photo', 'other'])
  echo(@Body() body?: { text: string }) {
    return { length: body?.text.length };
  }
}

describe('allowPhotoBody', () => {
  let app: INestApplication<App>;
  const send = (path: string, length: number) =>
    request(app.getHttpServer())
      .post(path)
      .send({ text: 'a'.repeat(length) });

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [EchoController],
    }).compile();
    app = module.createNestApplication();
    allowPhotoBody(app, '/photo');
    await app.init();
  });
  afterAll(() => app.close());

  it('acepta una foto en su ruta', () =>
    send('/photo', 500_000).expect(201, { length: 500_000 }));

  it('las demás rutas siguen leyendo el body, con el límite normal', async () => {
    await send('/other', 5).expect(201, { length: 5 });
    await send('/other', 500_000).expect(413);
  });
});
