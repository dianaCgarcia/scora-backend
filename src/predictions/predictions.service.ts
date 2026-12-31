import {
  BadGatewayException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Collection, RatingType } from '@prisma/client';
import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { z } from 'zod';
import { CollectionPermissionsService } from '../common/permissions/collection-permissions.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreatePredictionDto } from './dto/create-prediction.dto';
import {
  buildTastePrompt,
  PredictionSchema,
  RATED_ITEM_INCLUDE,
  RatedEvaluation,
  SYSTEM_PROMPT,
} from './prediction.prompt';

const DEFAULT_MODEL = 'claude-sonnet-5-6';
const DEFAULT_DAILY_LIMIT = 30;
const MIN_EVALUATIONS = 3;
const MAX_EVALUATIONS = 1000;
const MAX_SIMILAR_ITEMS = 3;
// Con el reintento suma menos que los 90 segundos que espera la app.
const TIMEOUT_MS = 40_000;
const MAX_RETRIES = 1;

const LANGUAGE_INSTRUCTION = {
  es: 'Escribí description y reason en español neutro, tratando a la persona de "tú".',
  en: 'Write description and reason in English.',
};

type RawPrediction = z.infer<typeof PredictionSchema>;

/**
 * Estima si a la persona le va a gustar el ítem de una foto, según lo que
 * evaluó en esa colección. Sirve para cualquier colección: los campos y la
 * escala salen de su configuración.
 */
@Injectable()
export class PredictionsService {
  private readonly logger = new Logger(PredictionsService.name);
  private readonly client: Anthropic | null;
  private readonly model: string;
  private readonly dailyLimit: number;

  // En memoria: se reinicia con el servidor. Es un freno contra el uso
  // excesivo; el tope real de gasto se pone en la consola de Claude.
  private usage = { day: '', countByUser: new Map<string, number>() };

  constructor(
    private readonly prisma: PrismaService,
    private readonly permissions: CollectionPermissionsService,
    config: ConfigService,
  ) {
    // Sin clave el resto de la API funciona igual.
    const apiKey = config.get<string>('ANTHROPIC_API_KEY')?.trim();
    this.client = apiKey
      ? new Anthropic({ apiKey, timeout: TIMEOUT_MS, maxRetries: MAX_RETRIES })
      : null;
    this.model = config.get<string>('ANTHROPIC_MODEL')?.trim() || DEFAULT_MODEL;
    this.dailyLimit =
      Number(config.get<string>('PREDICTIONS_DAILY_LIMIT')) ||
      DEFAULT_DAILY_LIMIT;
  }

  async predict(userId: string, dto: CreatePredictionDto) {
    // 'write' como en las evaluaciones: quien solo lee no tiene gustos cargados.
    const collection = await this.permissions.verify(
      dto.collectionId,
      userId,
      'write',
    );

    if (!this.client) {
      throw new ServiceUnavailableException('Predictions are not configured');
    }

    const [fields, evaluations] = await Promise.all([
      this.prisma.detailField.findMany({
        where: { collectionId: collection.id },
        select: { id: true, name: true },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      }),
      // Orden estable: el caché de Claude solo sirve si el texto no cambia.
      this.prisma.evaluation.findMany({
        where: { userId, item: { collectionId: collection.id } },
        include: RATED_ITEM_INCLUDE,
        orderBy: [{ item: { createdAt: 'desc' } }, { itemId: 'asc' }],
        take: MAX_EVALUATIONS,
      }),
    ]);

    if (evaluations.length < MIN_EVALUATIONS) {
      throw new UnprocessableEntityException(
        'Not enough evaluations to predict',
      );
    }

    this.consumeDailyLimit(userId);

    const prediction = await this.askClaude(
      this.client,
      buildTastePrompt(collection, fields, evaluations),
      dto,
    );

    return this.toResponse(prediction, collection, evaluations);
  }

  private async askClaude(
    client: Anthropic,
    tastePrompt: string,
    dto: CreatePredictionDto,
  ): Promise<RawPrediction> {
    try {
      const response = await client.messages.parse({
        model: this.model,
        max_tokens: 8000,
        system: SYSTEM_PROMPT,
        output_config: {
          effort: 'low',
          format: zodOutputFormat(PredictionSchema),
        },
        messages: [
          {
            role: 'user',
            content: [
              // Va primero y con caché (5 minutos): comparar varias botellas
              // seguidas no vuelve a pagar la tabla completa.
              {
                type: 'text',
                text: tastePrompt,
                cache_control: { type: 'ephemeral' },
              },
              {
                type: 'image',
                source: {
                  type: 'base64',
                  media_type: dto.mediaType,
                  data: dto.imageBase64,
                },
              },
              {
                type: 'text',
                text: `¿Le va a gustar el ítem de la foto? ${LANGUAGE_INSTRUCTION[dto.language]}`,
              },
            ],
          },
        ],
      });

      const { usage } = response;
      this.logger.log(
        `${response.model}: entrada ${usage.input_tokens}, ` +
          `caché escrito ${usage.cache_creation_input_tokens ?? 0}, ` +
          `caché leído ${usage.cache_read_input_tokens ?? 0}, ` +
          `salida ${usage.output_tokens}`,
      );

      if (response.stop_reason !== 'end_turn' || !response.parsed_output) {
        throw new Anthropic.AnthropicError(
          `Respuesta sin resultado: ${response.stop_reason}`,
        );
      }

      return response.parsed_output;
    } catch (error) {
      if (!(error instanceof Anthropic.AnthropicError)) throw error;

      // Clave inválida, sin crédito, límite de uso o caída: el detalle queda en
      // el log y nunca llega a la app.
      this.logger.error(`Claude no pudo responder: ${error.message}`);
      throw new BadGatewayException('The prediction could not be completed');
    }
  }

  private toResponse(
    prediction: RawPrediction,
    collection: Collection,
    evaluations: RatedEvaluation[],
  ) {
    const { alreadyRatedRow, similarRows, predictedRating, ...rest } =
      prediction;

    // El modelo podría devolver una fila que no existe.
    const toRatedItem = (row: number | null) => {
      const evaluation = row === null ? undefined : evaluations[row - 1];
      if (!evaluation) return null;
      return {
        id: evaluation.itemId,
        name: evaluation.item.name,
        simpleRating: evaluation.simpleRating,
        numericRating: evaluation.numericRating,
      };
    };

    const alreadyRated = prediction.identified
      ? toRatedItem(alreadyRatedRow)
      : null;
    const similarItems = prediction.identified
      ? [...new Set(similarRows)]
          .filter((row) => row !== alreadyRatedRow)
          .map(toRatedItem)
          .filter((item) => item !== null)
          .slice(0, MAX_SIMILAR_ITEMS)
      : [];

    return {
      ...rest,
      predictedRating: prediction.identified
        ? this.fitToScale(predictedRating, collection)
        : null,
      alreadyRated,
      similarItems,
    };
  }

  private fitToScale(
    rating: number | null,
    collection: Collection,
  ): number | null {
    if (rating === null || collection.ratingType !== RatingType.NUMERIC) {
      return null;
    }

    const min = collection.numericMin ?? rating;
    const max = collection.numericMax ?? rating;
    const clamped = Math.min(Math.max(rating, min), max);
    return collection.allowDecimals
      ? Number(clamped.toFixed(1))
      : Math.round(clamped);
  }

  private consumeDailyLimit(userId: string) {
    const day = new Date().toISOString().slice(0, 10);
    if (this.usage.day !== day) {
      this.usage = { day, countByUser: new Map() };
    }

    const count = this.usage.countByUser.get(userId) ?? 0;
    if (count >= this.dailyLimit) {
      throw new HttpException(
        'Daily prediction limit reached',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    this.usage.countByUser.set(userId, count + 1);
  }
}
