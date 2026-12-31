import { HttpException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CollectionPermissionsService } from '../common/permissions/collection-permissions.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreatePredictionDto } from './dto/create-prediction.dto';
import { PredictionsService } from './predictions.service';

const collection = {
  id: 'c1',
  name: 'VINOS',
  description: null,
  ratingType: 'NUMERIC',
  numericMin: 1,
  numericMax: 10,
  allowDecimals: false,
};

const evaluations = [9, 8, 4].map((numericRating, index) => ({
  itemId: `i${index + 1}`,
  simpleRating: null,
  numericRating,
  notes: index === 0 ? 'Con | cuerpo\ny taninos' : null,
  item: {
    name: `VINO ${index + 1}`,
    detailValues: [
      {
        fieldId: 'f1',
        valueString: null,
        valueNumber: null,
        valueStringArray: ['TANNAT', 'MERLOT'],
      },
    ],
  },
}));

const answer = {
  identified: true,
  name: 'Vino nuevo',
  description: 'Tannat · 2022',
  verdict: 'LIKE',
  confidence: 'HIGH',
  predictedRating: 12.4,
  reason: 'Te gustó el Vino 1.',
  alreadyRatedRow: null,
  similarRows: [1, 1, 2, 99],
};

const dto: CreatePredictionDto = {
  collectionId: 'c1',
  imageBase64: 'AAAA',
  mediaType: 'image/jpeg',
  language: 'es',
};

// Se reemplaza fetch y no el SDK: así se prueba el pedido real a la API.
const fetchMock = jest.fn<Promise<Response>, [string, RequestInit]>();

interface SentBody {
  model: string;
  output_config: { format: { type: string } };
  messages: {
    content: {
      text?: string;
      cache_control?: object;
      source?: { data: string };
    }[];
  }[];
}

function reply(content: object, stopReason = 'end_turn', status = 200) {
  fetchMock.mockImplementation(() =>
    Promise.resolve(
      new Response(
        JSON.stringify(
          status === 200
            ? {
                id: 'msg_1',
                type: 'message',
                role: 'assistant',
                model: 'claude-sonnet-5-6',
                content: [{ type: 'text', text: JSON.stringify(content) }],
                stop_reason: stopReason,
                usage: { input_tokens: 1, output_tokens: 1 },
              }
            : content,
        ),
        { status, headers: { 'content-type': 'application/json' } },
      ),
    ),
  );
}

function createService(
  env: Record<string, string> = {},
  { rated = evaluations, config = collection } = {},
) {
  const prisma = {
    detailField: {
      findMany: jest.fn().mockResolvedValue([{ id: 'f1', name: 'CEPA' }]),
    },
    evaluation: { findMany: jest.fn().mockResolvedValue(rated) },
  };
  const permissions = { verify: jest.fn().mockResolvedValue(config) };

  return new PredictionsService(
    prisma as unknown as PrismaService,
    permissions as unknown as CollectionPermissionsService,
    new ConfigService({ ANTHROPIC_API_KEY: 'test', ...env }),
  );
}

async function statusOf(promise: Promise<unknown>) {
  const error: unknown = await promise.catch((e: unknown) => e);
  return error instanceof HttpException ? error.getStatus() : error;
}

describe('PredictionsService', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    fetchMock.mockReset();
    global.fetch = fetchMock as typeof fetch;
  });
  afterAll(() => {
    global.fetch = originalFetch;
  });

  it('manda la tabla de gustos con caché, la foto y el esquema', async () => {
    reply(answer);
    await createService().predict('u1', dto);

    const body = JSON.parse(
      fetchMock.mock.calls[0][1].body as string,
    ) as SentBody;
    const [taste, image] = body.messages[0].content;
    expect(body.model).toBe('claude-sonnet-5-6');
    expect(body.output_config.format.type).toBe('json_schema');
    expect(taste.cache_control).toEqual({ type: 'ephemeral' });
    expect(taste.text).toContain('Su promedio en 3 ítems es 7.0');
    expect(taste.text).toContain(
      '1|vino 1|tannat, merlot|9|Con cuerpo y taninos',
    );
    expect(image.source?.data).toBe('AAAA');
  });

  it('ajusta el puntaje a la escala y descarta filas repetidas o inexistentes', async () => {
    reply(answer);
    const result = await createService().predict('u1', dto);

    expect(result.predictedRating).toBe(10);
    expect(result.similarItems.map((item) => item.id)).toEqual(['i1', 'i2']);
    expect(result.alreadyRated).toBeNull();
  });

  it('avisa si el ítem ya estaba evaluado', async () => {
    reply({ ...answer, alreadyRatedRow: 1 });
    const result = await createService().predict('u1', dto);

    expect(result.alreadyRated).toMatchObject({ id: 'i1', numericRating: 9 });
    expect(result.similarItems.map((item) => item.id)).toEqual(['i2']);
  });

  it('no da puntaje en las colecciones de Me gusta', async () => {
    reply(answer);
    const service = createService(
      {},
      { config: { ...collection, ratingType: 'SIMPLE' } },
    );

    expect((await service.predict('u1', dto)).predictedRating).toBeNull();
  });

  it('sin clave responde 503 y con pocas evaluaciones 422, sin llamar a Claude', async () => {
    expect(
      await statusOf(
        createService({ ANTHROPIC_API_KEY: '' }).predict('u1', dto),
      ),
    ).toBe(503);
    expect(
      await statusOf(
        createService({}, { rated: evaluations.slice(0, 2) }).predict(
          'u1',
          dto,
        ),
      ),
    ).toBe(422);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('responde 502 si la clave no sirve o la respuesta queda cortada', async () => {
    reply({ type: 'error', error: { type: 'authentication_error' } }, '', 401);
    expect(await statusOf(createService().predict('u1', dto))).toBe(502);

    reply(answer, 'refusal');
    expect(await statusOf(createService().predict('u1', dto))).toBe(502);
  });

  it('limita las consultas por persona y por día', async () => {
    reply(answer);
    const service = createService({ PREDICTIONS_DAILY_LIMIT: '1' });

    await service.predict('u1', dto);
    expect(await statusOf(service.predict('u1', dto))).toBe(429);
    await expect(service.predict('u2', dto)).resolves.toBeDefined();
  });
});
